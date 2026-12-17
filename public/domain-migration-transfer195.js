/* Build 195: isolated same-tab handoff. Never load app.js here.
 * The destination owns an ephemeral nonextractable CryptoKey in IndexedDB.
 * Flow/ticket fragment is stripped before network requests; keys never enter URLs. */
(() => {
  'use strict';
  const C=window.FPDomainMigrationContract195,E=window.FPDomainMigrationCrypto195,L=window.FPProfileLock195;
  const LAUNCH='fpchat:migration:launch:v1';
  const hold=campaign=>'fpchat:migration:hold:'+campaign;
  const marker=campaign=>'fpchat:migration:completed:'+campaign;
  const title=document.getElementById('migrationTitle'),status=document.getElementById('migrationStatus');
  const primary=document.getElementById('migrationPrimary'),back=document.getElementById('migrationBack');
  const TOKEN=/^[A-Za-z0-9_-]{43}$/;
  let config=null,busy=false,dbPromise,locked=false,retryAction=null,retryTimer=null,lockAttempts=0;
  const FRAGMENT='fpchat:migration:fragment:v1';
  const initialHash=location.hash.slice(1);
  if(initialHash){
    sessionStorage.setItem(FRAGMENT,initialHash);
    history.replaceState(null,'',location.pathname);
  }
  const fragment=(initialHash||sessionStorage.getItem(FRAGMENT)||'').split('.');
  const forgetFragment=()=>sessionStorage.removeItem(FRAGMENT);
  const read=()=>L.readTransfer();
  const save=value=>L.saveTransfer(value);
  const clear=()=>L.clearTransfer();
  const setStatus=(message,heading='Перенос данных')=>{title.textContent=heading;status.textContent=message;};
  const button=(label,action)=>{primary.hidden=false;primary.textContent=label;primary.onclick=()=>run(action);};
  function setBack(url='/'){
    back.href=url;back.hidden=false;
    back.onclick=event=>{
      clearTimeout(retryTimer);forgetFragment();
      // A hash-only navigation would never rerun the cancel handler.
      const target=new URL(url,location.href);
      if(target.origin===location.origin&&target.pathname===location.pathname&&target.hash.startsWith('#cancel.')){
        event.preventDefault();void run(()=>cancel(target.hash.slice(8)));
      }
    };
  }
  const jump=(origin,parts)=>{forgetFragment();location.replace(origin+'/domain-migration#'+parts.join('.'));};
  function randomToken(){
    return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function db(){
    if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
      const request=indexedDB.open('fpchat-migration-recipient-v1',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('keys');
      request.onsuccess=()=>{const value=request.result;value.onversionchange=()=>value.close();resolve(value);};
      request.onerror=()=>reject(Error('RECIPIENT_STORAGE_UNAVAILABLE'));
      request.onblocked=()=>reject(Error('RECIPIENT_STORAGE_UNAVAILABLE'));
    });
    return dbPromise;
  }
  async function keyRecord(flow,action,value){
    const database=await db();
    return new Promise((resolve,reject)=>{
      const transaction=database.transaction('keys',action==='get'?'readonly':'readwrite');
      const store=transaction.objectStore('keys');
      const request=action==='get'?store.get(flow):action==='put'?store.put(value,flow):store.delete(flow);
      transaction.oncomplete=()=>resolve(request.result);
      transaction.onerror=transaction.onabort=()=>reject(Error('RECIPIENT_STORAGE_UNAVAILABLE'));
    });
  }
  async function call(name,body){
    // Retry identical operations, including the same encrypted envelope and
    // start nonce. Never retry authentication/conflict/expired-flow errors.
    const payload=JSON.stringify(body);
    for(let attempt=0;;attempt++){
      let response,json;
      try{
        response=await fetch('/api/domain-migration/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:payload,cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(15000)});
        json=await response.json();
      }catch(error){
        if(attempt>=2)throw error;
        await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
        continue;
      }
      if(response.ok&&json)return json;
      if(attempt<2&&(response.status===429||response.status>=500)){
        await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
        continue;
      }
      throw Error(json?.error||'TRANSFER_REQUEST_FAILED');
    }
  }
  function sessionFor(flow,role){
    const saved=read();
    if(!saved||saved.campaign!==config.campaign||saved.flow!==flow||saved.role!==role)throw Error('NO_LOCAL_TRANSFER');
    return saved;
  }
  function bind(session){
    return {campaign:config.campaign,flow:session.flow,from:config.from,to:config.to};
  }
  function equalBinding(actual,expected){
    return actual&&['campaign','flow','from','to'].every(key=>actual[key]===expected[key]);
  }
  function ensureBinding(data,session){
    if(!equalBinding(data?.binding,bind(session)))throw Error('INVALID_BINDING');
  }
  async function start(auto=true){
    if(config.role!=='from'||!config.enabled)throw Error('MIGRATION_DISABLED');
    sessionStorage.removeItem(hold(config.campaign));
    C.capture(localStorage); // Validate without modifying source or asking the relay for capacity.
    if(L.freezeRecord())throw Error('OTHER_TRANSFER_ACTIVE');
    const saved=read();
    const requestToken=saved?.phase==='request'&&saved.campaign===config.campaign?saved.requestToken:randomToken();
    save({role:'from',campaign:config.campaign,phase:'request',requestToken,auto});
    const data=await call('start',{requestToken});
    if(!TOKEN.test(data.flow)||!TOKEN.test(data.sourceToken)||!TOKEN.test(data.prepareToken))throw Error('INVALID_FLOW');
    save({role:'from',campaign:config.campaign,flow:data.flow,sourceToken:data.sourceToken,prepareToken:data.prepareToken,phase:'start',auto});
    L.freeze(data.flow,data.expiresAt);
    jump(config.to,['prepare',data.flow,data.prepareToken,auto?'auto':'manual']);
  }
  async function prepare(flow,prepareToken,auto=false){
    if(config.role!=='to'||!config.enabled)throw Error('MIGRATION_DISABLED');
    if(L.freezeRecord()&&L.freezeRecord().flow!==flow)throw Error('OTHER_TRANSFER_ACTIVE');
    let session=read();
    if(!session||session.flow!==flow||session.role!=='to'||session.campaign!==config.campaign){
      if(!TOKEN.test(prepareToken||''))throw Error('NO_LOCAL_TRANSFER');
      session={role:'to',campaign:config.campaign,flow,prepareToken,destinationToken:randomToken(),phase:'prepare',auto};
      save(session);
    }
    let key=await keyRecord(flow,'get');
    if(!key){
      const recipient=await E.createRecipient();
      key={...recipient,createdAt:Date.now()};
      await keyRecord(flow,'put',key);
      key=await keyRecord(flow,'get');
      if(!key?.privateKey||key.privateKey.extractable)throw Error('RECIPIENT_STORAGE_UNAVAILABLE');
    }
    await call('prepare',{flow,prepareToken:session.prepareToken,destinationToken:session.destinationToken,publicKey:key.publicKey});
    L.freeze(flow,Date.now()+10*60*1000);
    save({...session,phase:'receive'});
    jump(config.from,['send',flow]);
  }
  async function send(flow){
    if(config.role!=='from')throw Error('MIGRATION_DISABLED');
    const session=sessionFor(flow,'from');
    if(L.freezeRecord()&&L.freezeRecord().flow!==flow)throw Error('OTHER_TRANSFER_ACTIVE');
    save({...session,phase:'send'});
    const current=await call('status',{flow,sourceToken:session.sourceToken});
    if(current.stage==='completed')return confirm(flow);
    if(current.stage!=='uploaded'){
      const recipient=await call('recipient',{flow,sourceToken:session.sourceToken});
      ensureBinding(recipient,session);
      const bundle=C.capture(localStorage);
      const envelope=await E.seal(bundle,recipient.publicKey,bind(session));
      await call('upload',{flow,sourceToken:session.sourceToken,envelope});
    }
    jump(config.to,['receive',flow]);
  }
  async function receive(flow){
    if(config.role!=='to')throw Error('INVALID_DESTINATION');
    let session=sessionFor(flow,'to');
    if(L.freezeRecord()&&L.freezeRecord().flow!==flow)throw Error('OTHER_TRANSFER_ACTIVE');
    if(session.phase!=='imported'){
      save({...session,phase:'receive'});
      const key=await keyRecord(flow,'get');
      if(!key?.privateKey)throw Error('RECIPIENT_STORAGE_UNAVAILABLE');
      let data;
      try{data=await call('download',{flow,destinationToken:session.destinationToken});}
      catch(error){
        // The tab can close after the recipient is prepared but before the
        // source uploads. Reopen the source's original saved operation.
        if(error?.message==='SOURCE_NOT_READY')return jump(config.from,['send',flow]);
        throw error;
      }
      ensureBinding(data,session);
      const bundle=await E.open(data.envelope,key.privateKey,bind(session));
      // Do not run the main application before import. Refuse identity conflicts.
      // Membership is always enforced by existing chat APIs; no new participant
      // or recovery bypass is created by migration.
      if(localStorage.getItem(C.JOURNAL)!==null)C.rollback(localStorage);
      const imported=await window.FPProfileConflict195.importOrAsk(bundle,status,null,async()=>{
        // The relay may have expired or been cancelled during the decision.
        const fresh=await call('download',{flow,destinationToken:session.destinationToken});
        ensureBinding(fresh,session);
        sessionFor(flow,'to');
        if(L.freezeRecord()?.flow!==flow)throw Error('FLOW_EXPIRED');
      });
      if(!imported){
        try{await keyRecord(flow,'delete');}catch{}
        clear();L.thaw(flow);return jump(config.from,['cancel',flow]);
      }
      // Existing values must be readable before acknowledging the relay.
      if(C.planImport(localStorage,bundle).length)throw Error('IMPORT_VERIFICATION_FAILED');
      // Persistent, origin-local setup receipt: never import browser permission decisions.
      const setupKey='fpchat:profile-setup:v1';
      let previous=null;
      try{previous=JSON.parse(localStorage.getItem(setupKey)||'null');}catch{}
      if(previous?.campaign!==config.campaign||previous?.origin!==location.origin)
        localStorage.setItem(setupKey,JSON.stringify({campaign:config.campaign,origin:location.origin,seen:false}));
      localStorage.setItem('fpchat:notification-prompted','1');
      session={...session,phase:'imported'};
      save(session);
    }
    await call('complete',{flow,destinationToken:session.destinationToken});
    // The receipt is valid even if cleanup of the browser's ephemeral key fails.
    try{await keyRecord(flow,'delete');}catch{}
    clear();L.thaw(flow);
    return jump(config.from,['confirm',flow]);
  }
  async function confirm(flow){
    if(config.role!=='from')throw Error('INVALID_SOURCE');
    const session=sessionFor(flow,'from');
    const receipt=await call('status',{flow,sourceToken:session.sourceToken});
    if(receipt.stage!=='completed')throw Error('IMPORT_NOT_CONFIRMED');
    localStorage.setItem(marker(config.campaign),'1');
    clear();L.thaw(flow);forgetFragment();
    location.replace(config.to+'/');
  }
  async function cancel(flow){
    if(config.role!=='from')throw Error('INVALID_SOURCE');
    const session=sessionFor(flow,'from');
    try{
      const receipt=await call('status',{flow,sourceToken:session.sourceToken});
      if(receipt.stage==='completed')return confirm(flow);
      await call('abort',{flow,sourceToken:session.sourceToken});
    }catch{}
    clear();L.thaw(flow);forgetFragment();sessionStorage.removeItem(LAUNCH);
    sessionStorage.setItem(hold(config.campaign),'1');
    location.replace(config.from+'/');
  }
  function errorText(error){
    if(error?.message==='PREVIOUS_PUSH_ACTIVE')return 'Не удалось отключить прежние уведомления. Повторите перенос.';
    if(error?.message==='CONCURRENT_STORAGE_CHANGE')return 'Профиль изменился. Начните перенос заново.';
    if(error?.message==='GUEST_CHECK_FAILED')return 'Не удалось проверить пустой профиль. Проверьте подключение. Перенос можно продолжить.';
    if(['DESTINATION_IDENTITY_CONFLICT','DESTINATION_STATE_CONFLICT'].includes(error?.message))
      return 'На новом адресе есть сохранённые данные FPChat. Мы сохранили оба профиля. Продолжите в другом профиле браузера или вернитесь в чат.';
    if(error?.message==='PROFILE_BUSY'&&!navigator.locks)return 'Этот браузер не поддерживает безопасную блокировку профиля. Откройте FPChat в обновлённом браузере.';
    if(['PROFILE_BUSY','OTHER_TRANSFER_ACTIVE'].includes(error?.message))return 'Закройте другие вкладки FPChat и установленное приложение, затем повторите перенос.';
    if(error?.message==='FLOW_EXPIRED')return 'Срок операции истёк. Начните перенос заново со старого адреса.';
    if(error?.message==='NO_LOCAL_TRANSFER')return 'Браузер открыл перенос в другой вкладке или отдельном приложении. Вернитесь в старое приложение, сохраните зашифрованную копию и восстановите её в новом либо повторите перенос в том же браузере.';
    if(error?.message==='RECIPIENT_STORAGE_UNAVAILABLE')return 'Браузер не смог сохранить временный ключ. Продолжать перенос небезопасно.';
    return 'Не удалось завершить перенос. Исходные данные не удалены. Попробуйте снова.';
  }
  async function run(action){
    if(busy)return;
    clearTimeout(retryTimer);retryTimer=null;retryAction=null;busy=true;primary.hidden=true;back.hidden=true;
    document.getElementById('migrationBackup').hidden=true;
    setStatus('Безопасно переносим данные. Не закрывайте эту вкладку…');
    try{await action();forgetFragment();}catch(error){
      setStatus(errorText(error),'Перенос приостановлен');
      document.getElementById('migrationBackup').hidden=config?.role!=='from';
      if(error?.message==='PROFILE_BUSY'&&navigator.locks&&lockAttempts++<30){
        setStatus('Закройте другие вкладки FPChat на этом устройстве. Переезд продолжится автоматически.','Ожидаем закрытия вкладок');
        retryTimer=setTimeout(()=>void run(boot),2000);
      }
      const saved=read();
      const requested=TOKEN.test(fragment[1]||'')?fragment[1]:null;
      if(locked&&requested&&saved?.flow&&saved.flow!==requested){
        // A stale/new fragment must not cancel or thaw a different operation.
        setBack(config?.role==='to'?config.from+'/domain-migration#cancel.'+requested:'/');
        return;
      }
      const transient=['TypeError','TimeoutError','AbortError','SyntaxError'].includes(error?.name)||['TRANSFER_REQUEST_FAILED','RELAY_BUSY','MIGRATION_FAILED','GUEST_CHECK_FAILED'].includes(error?.message);
      if(transient){
        // Keep the current nonce/phase. Do not discard an uploaded envelope
        // just because the connection is temporarily unavailable.
        retryAction=action;button('Продолжить перенос',action);
        if(config&&saved?.role==='from'&&saved.flow)setBack(config.from+'/domain-migration#cancel.'+saved.flow);
        else if(config&&saved?.role==='to'&&saved.phase!=='imported'&&saved.flow){
          setBack(config.from+'/domain-migration#cancel.'+saved.flow);
          if(locked)back.onclick=()=>{forgetFragment();clear();L.thaw(saved.flow);};
        }
        return;
      }
      if(!locked){
        if(config?.role==='from'&&!retryTimer){sessionStorage.setItem(hold(config.campaign),'1');sessionStorage.removeItem(LAUNCH);}
        const flow=fragment[1];
        setBack(config?.role==='to'&&TOKEN.test(flow||'')?config.from+'/domain-migration#cancel.'+flow:'/');
        button('Повторить',boot);return;
      }
      if(config?.role==='from'){
        sessionStorage.setItem(hold(config.campaign),'1');
        sessionStorage.removeItem(LAUNCH);
        button('Начать заново',async()=>{
          if(saved?.sourceToken)try{await call('abort',{flow:saved.flow,sourceToken:saved.sourceToken});}catch{}
          L.thaw(saved?.flow);clear();await start();
        });
        setBack(saved?.sourceToken?config.from+'/domain-migration#cancel.'+saved.flow:config.from+'/');
      }else if(config?.role==='to'){
        if(saved?.phase!=='imported')L.thaw(saved?.flow);
        if(saved?.phase==='imported')button('Повторить подтверждение',()=>receive(saved.flow));
        setBack(saved?.phase==='imported'?config.to+'/':saved?.flow?config.from+'/domain-migration#cancel.'+saved.flow:config.from+'/');
        if(saved?.phase!=='imported'&&saved?.flow)back.onclick=()=>{forgetFragment();clear();L.thaw(saved.flow);};
      }else {setBack('/');button('Повторить',boot);}
    }finally{busy=false;}
  }
  async function boot(){
    const response=await fetch('/api/domain-migration/config',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('MIGRATION_DISABLED');
    config=await response.json();
    if(location.origin!==config[config.role]||config.schema!==C.SCHEMA)throw Error('INVALID_ORIGIN');
    if(!await L.acquire('exclusive'))throw Error('PROFILE_BUSY');
    locked=true;
    const [phase,flow,token,mode]=fragment;
    if(phase==='retry'&&fragment.length===1&&config.role==='from'&&config.enabled){
      setStatus('Прежние данные не удалены. Повторный перенос проверит совместимость профилей.','Повторить перенос');
      button('Переезжаем',async()=>{const saved=read();if(saved?.sourceToken)try{await call('abort',{flow:saved.flow,sourceToken:saved.sourceToken});}catch{}L.thaw(saved?.flow);clear();await start();});
      setBack(config.from+'/');return;
    }
    if(phase){
      if(!TOKEN.test(flow||''))throw Error('INVALID_FLOW');
      if(phase==='prepare'&&fragment.length===4&&TOKEN.test(token||'')&&['auto','manual'].includes(mode))return prepare(flow,token,mode==='auto');
      if(phase==='send'&&fragment.length===2)return send(flow);
      if(phase==='receive'&&fragment.length===2)return receive(flow);
      if(phase==='confirm'&&fragment.length===2)return confirm(flow);
      if(phase==='cancel'&&fragment.length===2)return cancel(flow);
      throw Error('INVALID_FLOW');
    }
    const saved=read();
    if(saved?.campaign===config.campaign&&saved.role===config.role){
      if(config.role==='from'&&saved.phase==='request'&&config.enabled)return start(saved.auto);
      if(config.role==='from'&&saved.phase==='start'&&config.enabled)return jump(config.to,['prepare',saved.flow,saved.prepareToken,saved.auto?'auto':'manual']);
      if(config.role==='from'&&saved.phase==='send')return send(saved.flow);
      if(config.role==='to'&&saved.phase==='prepare')return prepare(saved.flow,saved.prepareToken,saved.auto);
      if(config.role==='to'&&['receive','imported'].includes(saved.phase))return receive(saved.flow);
    }
    if(config.role==='from'&&localStorage.getItem(marker(config.campaign))==='1')return location.replace(config.to+'/');
    if(!config.enabled||config.role!=='from')throw Error('MIGRATION_DISABLED');
    if(sessionStorage.getItem(LAUNCH)===config.campaign){
      sessionStorage.removeItem(LAUNCH);
      return start(true);
    }
    setStatus('Чаты, ключи доступа и настройки будут перенесены на '+new URL(config.to).hostname+'. Исходные данные останутся на старом сайте.','FPChat переезжает');
    button('Переезжаем',start);setBack(config.from+'/');
  }
  window.addEventListener('pagehide',()=>clearTimeout(retryTimer));
  window.addEventListener('online',()=>{if(!busy&&retryAction)void run(retryAction);});
  run(boot);
})();
