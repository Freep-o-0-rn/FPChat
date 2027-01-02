(()=>{
  'use strict';
  function createAccountUI209(root=document,embedded=null){
  const A=window.FPAccount200,C=window.FPDomainMigrationContract195;
  const $=id=>embedded?root.querySelector('#'+id):document.getElementById(id),form=$('content'),foot=$('footer'),status=$('status');
  const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;};
  const params=new URLSearchParams(embedded?embedded.route:location.search),mode=params.get('mode');
  const fromProfile=params.get('from')==='profile',fromDevices=params.get('from')==='devices',fromSettings=params.get('from')==='settings';
  const returnToDevices=()=>embedded?embedded.onBack():location.replace('/?settings=devices200');
  const returnToProfile=()=>embedded?embedded.onBack():location.replace('/?settings=profile');
  if(mode==='devices'||fromProfile||fromDevices||fromSettings){
    const back=$('back'),title=fromDevices?'Устройства':mode==='devices'||fromSettings?'Настройки':'Профиль';
    back.href=fromDevices?'/?settings=devices200':mode==='devices'||fromSettings?'/?settings=main':'/?settings=profile';
    back.setAttribute('aria-label','Назад · '+title);
    back.querySelector('span').textContent=fromDevices?'Назад':title;
  }
  // The OS chooses the actual verification method (Face ID, fingerprint,
  // device code or another supported authenticator). Use iPhone terminology
  // only on iPhone; other platforms keep the generic label.
  const faceID208=/iPhone/i.test(navigator.userAgent);
  const bioLabel208=faceID208?'Face ID':'Биометрия';
  const bioAction208=faceID208?'Face ID':'биометрию';
  const bioRetry208=faceID208?'Повторить Face ID':'Повторить биометрию';
  const backLink=$('back'),backLabel=backLink.querySelector('span').textContent,backAria=backLink.getAttribute('aria-label');
  let stop=()=>{},busy=false,guest,meta,submit,enteredWelcome205=false,disposed=false,screenVersion209=0;
  const messages={DEVICE_TRUST_REQUIRED:"На новом устройстве в первые 24 часа завершайте прежние сеансы или меняйте пароль с ранее подключённого устройства.",DEVICE_NAME:"Введите название от 1 до 48 символов.",
    PIN_SETUP:'Сначала настройте PIN-код в разделе «Безопасность».',
    PIN_WEAK:'Выберите четыре цифры, отличные от простых последовательностей и повторов.',
    PIN_INVALID:'Неверный PIN-код. Попробуйте ещё раз.',
    PIN_LOCKED:'Слишком много неверных попыток. Восстановите PIN-код в разделе «Безопасность».',
    PAIR_REJECTED:'Вход отклонён на доверенном устройстве.',
    LAST_KEY:'Сначала добавьте второй ключ доступа для служебного аккаунта.',
    STEP_UP:'Вернитесь в аккаунт и подтвердите доступ к управлению паролем и ключом доступа.',
    ACCOUNT_BLOCKED:'Доступ к аккаунту приостановлен.',LAST_ADMIN:'Нельзя снять роль последнего администратора.',
    AUDIT_INTEGRITY:'Проверка журнала не пройдена. Результат недоступен.',NO_SESSION:'Этот сеанс уже завершён.',
    ALREADY_SIGNED_IN:'Устройство уже авторизовано. Вернитесь в настройки аккаунта.',
    PASSWORD_STEP:'Время подтверждения истекло. Начните смену пароля заново.',KEY_NAME:'Введите название от 1 до 48 символов.',
    PASSWORD_LENGTH:'Пароль должен содержать от 6 до 256 символов.',PASSWORD_MATCH:'Пароли не совпадают.',
    USERNAME_INVALID:'Используйте от 1 до 32 латинских букв, цифр или знак подчёркивания. Некоторые имена зарезервированы.',
    LOGIN_PROOF:'Это логин текущего гостя. На этом устройстве не удалось подтвердить право на него. Попробуйте исходный браузер или выберите другой логин.',
    USERNAME_TAKEN:'Этот логин занят.',PROFILE_MISMATCH:'Для переноса используйте текущий @username.',
    INVALID_NAME:'Введите имя.',
    INVALID_QUESTION:'Задайте вопрос от 1 до 100 символов. Не пишите в нём пароль или ответ.',
    INVALID_ANSWER:'Введите секретный ответ. Он не должен совпадать с паролем или вопросом.',
    ANSWER:'Ответ не подошёл. Проверьте фразу или подтвердите вход на другом устройстве.',
    GROUP_IDENTITY_MIGRATION_REQUIRED:'Не удалось безопасно перенести ключи групп. Исходный профиль не изменён. Вернитесь в гостевой профиль на исходном устройстве.',
    GROUP_IDENTITY_MISMATCH:'Ключ групп не совпадает. Исходный профиль не изменён.',
    GUEST_PROOF:'Повторите регистрацию с начала. Гостевой профиль не изменён.',
    LEGACY_CHANGED:'Во время регистрации изменились данные чатов. Вернитесь к началу регистрации и проверьте список ещё раз.',
    CREDENTIALS:'Проверьте логин и пароль.',RECOVERY:'Проверьте логин и резервный ключ.',
    SESSION_REQUIRED:'Сеанс завершён. Войдите заново.',PAIR_EXPIRED:'Время подтверждения истекло. Начните вход заново.',
    WRONG_PAIR:'Код относится к другому аккаунту или уже использован.',PASSKEY:'Не удалось подтвердить ключ доступа.',
    RATE_LIMIT:'Слишком много попыток. Подождите минуту.',NETWORK:'Сервер недоступен. Повторите попытку.',
    ACCOUNT_ORIGIN:'Сервер отклонил адрес приложения. Код ACCOUNT_ORIGIN.',
    ACCOUNT_ORIGIN_CONFIG:'Проверьте HTTPS-адрес аккаунтов в настройках сервера. Код CONFIG.',
    ACCOUNT_ORIGIN_HOST:'Сервер не распознал домен '+location.host+'. Проверьте адрес аккаунтов и заголовок Host. Код HOST.',
    ACCOUNT_ORIGIN_PROXY:'Прокси передал локальный адрес вместо '+location.host+'. Проверьте передачу Host. Код PROXY.',
    ACCOUNT_ORIGIN_MISSING:'Сервер не получил адрес источника запроса. Код MISSING.',
    ACCOUNT_ORIGIN_MISMATCH:'Адрес приложения расходится с адресом, который получил сервер. Код MISMATCH.',
    ACCOUNT_ORIGIN_FETCH_SITE:'Браузер пометил запрос как переход с другого сайта. Код FETCH_SITE.',
    DECRYPT:'Не удалось открыть зашифрованную копию. Локальные чаты сохранены.',LOCKED:'Локальный ключ недоступен.',
    PROFILE_BUSY:'Закройте другие вкладки FPChat и повторите попытку.',ACCOUNT_NOT_FOUND:'Аккаунт не найден.',
    SELF_ROLE:'Нельзя менять собственную роль.',FORBIDDEN:'Для действия недостаточно прав.',ROLE_CHANGED:'Роль уже изменилась. Обновите данные.',
    ROOM_CONFLICT:'Ключи чата различаются на устройствах. Обновление приостановлено.',INVALID_PAIR:'Отсканируйте новый QR-код FPChat.',
    CONFLICT:'На устройстве есть гостевой профиль. Сохраните его как отдельный аккаунт или войдите в другом профиле браузера.',
    BIG:'Копия превышает допустимый объём.',INVALID_PROFILE:'Данные профиля не прошли проверку.'
  };
  const fail=key=>{throw Error(key);};
  function notice(text,ok=false){status.className=ok?'ok':'';status.textContent=text;}
  function error(e){notice(messages[e.message]||(/NotAllowed|Abort/.test(e.name)?'Подтверждение отменено или недоступно.':'Не удалось завершить действие. Повторите попытку.'));}
  async function run(fn){
    if(busy||disposed)return;busy=true;notice('');embedded?.setBusy(true);
    form.setAttribute('aria-busy','true');
    const transfer=form.querySelector('.transfer-choices206');
    if(transfer)transfer.disabled=true;
    try{await fn();}catch(e){error(e);}
    finally{if(transfer)transfer.disabled=false;busy=false;form.removeAttribute('aria-busy');if(!disposed)embedded?.setBusy(false);}
  }
  function screen(title,summary){
    if(disposed)return;
    screenVersion209++;stop();stop=()=>{};submit=null;
    $('title').textContent=title;$('summary').textContent=summary;$('summary').removeAttribute('aria-live');
    backLink.onclick=null;backLink.querySelector('span').textContent=backLabel;backLink.setAttribute('aria-label',backAria);
    form.replaceChildren();form.classList.remove('registration206','welcome205','security210');delete form.dataset.registrationStep;foot.replaceChildren();notice('');
    const img=$('hero').querySelector('img');
    img.src=A.read(A.MARK)&&A.read(A.AVATAR)||'/icons/icon-192x192.png';
    if(embedded)embedded.onScreen(title);else window.scrollTo(0,0);
  }
  const note=text=>form.append(el('small',text));
  function button(text,fn,cls='',host=form){
    const b=el('button',text,cls);b.type='button';b.onclick=()=>run(fn);host.append(b);return b;
  }
  function primary(text,fn){submit=fn;const b=el('button',text,'primary');b.type='submit';form.append(b);}
  form.onsubmit=e=>{e.preventDefault();if(submit)run(submit);};
  function field(label,id,type='text',autocomplete='off',value=''){
    const l=el('label',label),input=el('input');input.type=type;input.id=id;
    input.autocomplete=autocomplete;input.autocapitalize='none';input.spellcheck=false;
    input.value=value;input.maxLength=type==='password'?256:48;
    l.append(input);form.append(l);return input;
  }
  const loginField=()=>field('Логин','login','text','username');
  const passwordField=()=>field('Пароль','password','password','current-password');
  function pinPad(title,summary,action,back,biometric,{autoBiometric=false,pinLocked=false}={}){
    screen(title,summary);
    form.classList.add('pin208-screen');
    // An in-memory PIN buffer only. No input, password field, contenteditable,
    // autofocus, hidden field or DOM value for autofill/IME to attach to.
    let digits='',active=true,locked=pinLocked,attempted=false,timer=null,retry=null;
    const display=el('div','','pin208-display');display.id='pin204';
    display.setAttribute('role','status');display.setAttribute('aria-live','polite');
    const dots=Array.from({length:4},()=>{const n=el('span','','pin208-dot');n.setAttribute('aria-hidden','true');display.append(n);return n;});
    const count=el('span','','pin208-sr');display.append(count);form.append(display);
    const pad=el('div','','pin204-pad');form.append(pad);
    const paint=()=>{
      dots.forEach((dot,i)=>dot.classList.toggle('filled',i<digits.length));
      count.textContent='PIN-код: введено '+digits.length+' из 4 цифр';
    };
    paint();
    const clear=()=>{digits='';paint();};
    const lockDigits=()=>{
      locked=true;clear();
      for(const b of pad.querySelectorAll('button'))b.disabled=true;
    };
    const send=async()=>{
      if(!active||locked||digits.length!==4)return;
      const pin=digits;clear();
      try{await action({pin});}
      catch(e){if(e.message==='PIN_LOCKED')lockDigits();throw e;}
    };
    const add=digit=>{
      if(!active||locked||busy||digits.length>=4)return;
      // If the user starts typing before the scheduled scan, respect their
      // choice and do not interrupt the PIN with an automatic OS prompt.
      if(autoBiometric&&!attempted){attempted=true;if(retry)retry.hidden=false;}
      digits+=digit;paint();if(digits.length===4)void run(send);
    };
    const erase=()=>{if(active&&!locked&&!busy){digits=digits.slice(0,-1);paint();}};
    function key(digit){
      const b=el('button',digit);b.type='button';b.dataset.pinDigit=digit;
      b.onclick=()=>add(digit);pad.append(b);
    }
    for(const digit of '123456789')key(digit);
    const spacer=el('span','','pin208-spacer');spacer.setAttribute('aria-hidden','true');pad.append(spacer);
    key('0');
    const del=el('button','⌫');del.type='button';del.setAttribute('aria-label','Удалить цифру');del.onclick=erase;pad.append(del);
    if(locked)lockDigits();
    async function verifyBiometric(){
      if(!active||!biometric)return;
      attempted=true;clear();if(retry)retry.hidden=true;
      $('summary').textContent=faceID208?'Проверяем Face ID…':'Подтверждаем системную проверку…';
      try{await biometric();}
      catch(e){
        if(!active)return;
        $('summary').textContent=summary;
        if(retry)retry.hidden=false;
        if(/NotAllowed|Abort|NotSupported|Security|InvalidState/.test(e.cause?.name||e.name)||e.message==='PASSKEY'){
          notice((faceID208?'Face ID не подтверждён. ':'Биометрия не подтверждена. ')+(locked?'Повторите попытку или восстановите PIN-код.':'Повторите попытку или введите PIN-код.'));
        }else throw e;
      }
    }
    if(biometric){
      retry=button(autoBiometric?bioRetry208:'Подтвердить через '+bioLabel208,verifyBiometric,'primary');
      retry.id='bioRetry208';retry.hidden=autoBiometric;
    }
    const onKey=e=>{
      if(!active||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)||e.target?.isContentEditable)return;
      if(/^\d$/.test(e.key)){e.preventDefault();if(!e.repeat)add(e.key);}
      else if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();erase();}
    };
    const schedule=()=>{
      if(!active||!autoBiometric||!biometric||attempted||document.visibilityState!=='visible'||timer!==null)return;
      timer=setTimeout(()=>{
        timer=null;
        if(!active||attempted||document.visibilityState!=='visible')return;
        if(busy){schedule();return;}
        attempted=true;void run(verifyBiometric);
      },50);
    };
    document.addEventListener('keydown',onKey);
    document.addEventListener('visibilitychange',schedule);
    stop=()=>{active=false;digits='';clearTimeout(timer);document.removeEventListener('keydown',onKey);document.removeEventListener('visibilitychange',schedule);form.classList.remove('pin208-screen');};
    submit=send;backTo(back,'Отмена');
    schedule();
  }
  function spinner204(text){
    form.append(el('div','','spinner204'),el('p',text,'wait204'));
  }
  function newPassword(){
    const one=field('Новый пароль','newPassword','password','new-password');
    note('От 6 символов. Лучше использовать длинную уникальную фразу.');
    const two=field('Повторите пароль','repeat','password','new-password');
    return ()=>{
      if(Array.from(one.value).length<6)fail('PASSWORD_LENGTH');
      if(one.value!==two.value)fail('PASSWORD_MATCH');
      return one.value;
    };
  }
  function readOnly(text){
    const t=el('textarea');t.value=text;t.readOnly=true;t.onclick=()=>t.select();form.append(t);return t;
  }
  function row(title,detail){
    const r=el('div','','row'),copy=el('div');
    copy.append(el('b',title),el('small',detail));r.append(copy);form.append(r);return r;
  }
  const backTo=(fn,label='Назад')=>{
    backLink.onclick=e=>{e.preventDefault();run(fn);};
    backLink.querySelector('span').textContent='Назад';backLink.setAttribute('aria-label','Назад');
    if(!embedded||label==='Отмена')return button(label,fn,'',foot);
  };
  function link(label,href){const a=el('a',label);a.href=href;foot.append(a);return a;}
  async function library(path){
    if(document.querySelector('script[data-lib="'+path+'"]'))return;
    await new Promise((ok,no)=>{
      const script=el('script');script.src='/account-assets/'+path+'.js';script.dataset.lib=path;
      script.onload=ok;script.onerror=()=>{script.remove();no(Error('NETWORK'));};document.head.append(script);
    });
  }
  const stamp=ts=>new Date(ts).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
  const label=A.deviceLabel;
  async function photo(file){
    if(!file)return '';
    if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>12*1024*1024)fail('BIG');
    const img=new Image(),url=URL.createObjectURL(file);
    try{
      img.src=url;await img.decode();
      const canvas=el('canvas');canvas.width=canvas.height=192;
      const w=img.naturalWidth,h=img.naturalHeight,side=Math.min(w,h);
      canvas.getContext('2d').drawImage(img,(w-side)/2,(h-side)/2,side,side,0,0,192,192);
      const original206=await new Promise((resolve,reject)=>{
        const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('PHOTO_INVALID'));reader.readAsDataURL(file);
      });
      return {thumbnail:canvas.toDataURL('image/jpeg',.8),original206};
    }finally{URL.revokeObjectURL(url);}
  }
  function avatarField(){
    const a=field('Аватар · по желанию','avatar','file');
    a.accept='image/png,image/jpeg,image/webp';return a;
  }
  function guestDevices(){
    screen('Устройства','Сейчас вы используете гостевой профиль. Для синхронизации чатов на нескольких устройствах нужен аккаунт.');
    button('Создать аккаунт',register,'primary');
    button('Войти в аккаунт',login,guest.canEnroll?'':'primary');
    button('Войти по QR-коду',()=>pair());
    form.append(el('h2','Текущее устройство'));
    row(label(),'Гостевой профиль');
  }
  function backFromGuest(){
    if(enteredWelcome205&&!A.read(A.ID))return welcome205();
    if(mode==='devices')return guestDevices();
    if(fromDevices)return returnToDevices();
    if(fromProfile)return returnToProfile();
    guestHome();
  }
  function guestHome(){
    screen('Ваш FPChat','Создайте аккаунт для синхронизации чатов на разных устройствах.');
    if(!guest.registered)button('Создать аккаунт',()=>A.read(A.ID)?register():location.replace('/account?mode=register'),'primary');
    button('Войти в аккаунт',login);
    button('Войти по QR-коду',()=>pair());
    button('Восстановить доступ',reset);
    link('Резервная копия профиля','/profile-transfer');
    if(!guest.registered)guestLink205();
  }
  function guestSummary(){
    const prefix='fpchat:room:';
    const ids=new Set(Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)));
    let contacts=0,other=!!(guest.room||guest.username||A.read(A.AVATAR)||!/^Гость-\d{5}$/.test(A.read(A.NICK)||''));
    try{
      for(const c of A.json('fpchat:active-chats',[]))ids.add(c.roomId);
      contacts=new Set(A.json(A.CONTACTS,[])).size;
      for(const k of [A.FAVORITES,'fpchat:chat-request-pending-rooms:v1','fpchat:room-names','fpchat:room-mute']){
        if(Object.keys(A.json(k,{})).length)other=true;
      }
      if(Object.keys(localStorage).some(k=>/^fpchat:(draft|hidden-messages:|deleted-messages:|scroll190:)/.test(k)))other=true;
    }catch{other=true;}
    const groups=Number(guest?.groups230)||0;return {chats:ids.size,groups,contacts,present:!!(ids.size||groups||contacts||other)};
  }
  async function unused(){
    try{
      const res=await fetch('/api/profile/unused-guest',{method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId:A.read(A.ID),guest:A.read(A.NICK),registration:true})});
      return res.ok&&(await res.json()).unused===true;
    }catch{return false;}
  }
  async function register(){
    const before=C.guestSnapshot(localStorage),summary=guestSummary();
    if(!summary.present&&await unused()){
      C.checkGuest(localStorage,before);
      return registrationForm({clean:true,empty:true,before});
    }
    function choice(){
      screen('Перенести данные гостевого профиля?',
        'Чатов — '+summary.chats+' · Групп — '+summary.groups+' · Контактов — '+summary.contacts);
      button('Перенести данные',async()=>{
        C.checkGuest(localStorage,before);
        registrationForm({before,plan:await A.prepareRegistration(guest)});
      },'primary');
      button('Создать чистый аккаунт',()=>{
        screen('Удалить гостевой профиль?','После создания аккаунта гостевой профиль и его данные на этом устройстве будут удалены навсегда. Сообщения у собеседников останутся.');
        button('Удалить и продолжить',()=>registrationForm({clean:true,before}),'danger');
        button('Отмена',choice);
      });
      backTo(backFromGuest,'Отмена');
    }
    choice();
  }
  const normalizedLogin=input=>input.value.trim().replace(/^@/,'').toLowerCase();
  const validRegistrationLogin=user=>/^[a-z0-9_]{1,32}$/.test(user);
  async function verifyRegistrationLogin(user,clean,detached){
    if(!validRegistrationLogin(user))fail('USERNAME_INVALID');
    const current=user===guest.username;
    const source=current?await A.loginSource(guest,detached||clean):undefined;
    const result=await A.api('check-login',{login:user,source});
    if(result.status==='taken')fail('USERNAME_TAKEN');
    if(result.status==='unverified')fail('LOGIN_PROOF');
    if(result.status==='current')return {source,current:true};
    if(result.status!=='free')fail('NETWORK');
    if(current)fail('LEGACY_CHANGED');
    return {source:undefined,current:false};
  }
  function registrationLogin(input,clean,detached){
    const status=el('small');
    status.id='loginStatus';status.setAttribute('role','status');form.append(status);
    input.setAttribute('aria-describedby',status.id);
    input.maxLength=33;
    if(!clean&&guest.username){
      if(!input.value)input.value=guest.username;
      input.readOnly=!detached;
    }
    let timer,revision=0;
    function show(text,kind=''){
      status.textContent=text;
      status.dataset.state=kind;
    }
    async function check(final=false){
      clearTimeout(timer);
      const seq=++revision,user=normalizedLogin(input);
      if(!validRegistrationLogin(user)){
        show('От 1 до 32 символов. Латинские буквы, цифры и _.',user?'error':'');
        if(final)fail('USERNAME_INVALID');
        return;
      }
      show('Проверяем логин…');
      try{
        const result=await verifyRegistrationLogin(user,clean,detached);
        if(seq!==revision||user!==normalizedLogin(input)||!input.isConnected){
          if(final)fail('LEGACY_CHANGED');
          return;
        }
        if(result.current){
          show('@'+user+' — ваш текущий логин. Он сохранится.','ok');
          return result.source;
        }
        show('@'+user+' свободен','ok');
      }catch(e){
        if(seq===revision&&input.isConnected)show(messages[e.message]||messages.NETWORK,'error');
        if(final)throw e;
      }
    }
    input.addEventListener('input',()=>{
      revision++;clearTimeout(timer);notice('');show('');
      timer=setTimeout(()=>check(),320);
    });
    stop=()=>{revision++;clearTimeout(timer);};
    check();
    return ()=>check(true);
  }
  const registrationQuestions=[
    'Кличка первого питомца',
    'Название улицы, на которой вы выросли',
    'Имя друга детства',
    'Название первой школы',
    'Любимая компьютерная игра'
  ];
  function registrationForm({clean=false,empty=false,before,plan}){
    C.checkGuest(localStorage,before);
    const {data:preview,proof,retained,detached=false}=plan||{data:{nick:'',avatar:''},retained:[]};
    const available=new Set(Object.keys(preview).filter(k=>/^(room|pending)\//.test(k)).map(k=>k.split('/')[1]));
    const initialAvatar=preview.avatar||'';
    const draft={name:/^Гость-/.test(preview.nick)?'':preview.nick,login:clean?'':guest.username||'',
      password:'',repeat:'',template:'',question:'',answer:'',useKey:false,avatar:initialAvatar,backup:'',excluded:new Set()};
    const steps=()=>[...(available.size||retained.length?['transfer']:[]),'name','login','password','recovery','avatar',...(draft.useKey?['backup']:[])];
    let step;
    const text={
      transfer:['Перенос чатов','Выберите чаты для синхронизации между устройствами.'],
      name:['Как вас зовут?','Это имя будут видеть ваши собеседники.'],
      login:['Придумайте логин','По логину вас смогут найти в FPChat, если разрешён поиск.'],
      password:['Создайте пароль','Он нужен для входа в аккаунт.'],
      recovery:['Защитите доступ','Выберите секретный вопрос или резервный ключ.'],
      avatar:['Выберите аватар','Добавьте фотографию профиля или пропустите этот шаг.'],
      backup:['Сохраните резервный ключ','Он нужен при потере всех устройств. Храните его отдельно от пароля и никому не отправляйте.']
    };
    function advance(){
      const order=steps(),next=order[order.indexOf(step)+1];
      return next?show(next):finish();
    }
    function previous(){
      const order=steps(),prev=order[order.indexOf(step)-1];
      return prev?show(prev):(empty?backFromGuest():register());
    }
    function bind(input,key){
      input.addEventListener('input',()=>{draft[key]=input.value;notice('');});
      return input;
    }
    function show(key){
      step=key;
      const order=steps(),i=order.indexOf(key);
      screen(...text[key]);form.classList.add('registration206');
      form.dataset.registrationStep=key;
      const progress=el('div','','registration-progress206'),bar=el('div','','registration-bar206');
      progress.setAttribute('role','progressbar');progress.setAttribute('aria-label','Регистрация');
      progress.setAttribute('aria-valuemin','0');progress.setAttribute('aria-valuemax',String(order.length));
      progress.setAttribute('aria-valuenow',String(i+1));
      progress.append(el('small','Шаг '+(i+1)+' из '+order.length));
      for(let n=0;n<order.length;n++)bar.append(el('span','',n<=i?'complete':''));
      progress.append(bar);form.append(progress);
      backLink.querySelector('span').textContent='Назад';backLink.setAttribute('aria-label','Назад');
      backLink.onclick=e=>{e.preventDefault();run(previous);};
      backTo(previous,i===0&&empty?'Отмена':'Назад');
      if(key==='transfer'){
        if(available.size){
          const selection=el('fieldset','','transfer-choices206'),list=el('div','','transfer-list206'),choices=new Map();
          selection.setAttribute('aria-label','Перенос чатов');
          const warning=el('small','Выключенные чаты останутся здесь до выхода из аккаунта.');
          const summary=$('summary');summary.setAttribute('aria-live','polite');
          function toggle(host,title){
            const row=el('label'),input=el('input');
            input.type='checkbox';input.setAttribute('role','switch');input.checked=true;
            row.append(el('span',title),input);host.append(row);return input;
          }
          const all=toggle(selection,'Перенести все чаты');all.id='transferAll';
          function refresh(){
            draft.excluded=new Set([...choices].filter(([,input])=>!input.checked).map(([room])=>room));
            const n=available.size-draft.excluded.size;
            all.checked=n===available.size;summary.textContent='Выбрано чатов — '+n+' из '+available.size;
            warning.hidden=all.checked;
          }
          all.onchange=()=>{for(const input of choices.values())input.checked=all.checked;refresh();};
          const ordered=new Set([...A.json('fpchat:active-chats',[]).map(x=>x?.roomId),...available]);
          for(const room of ordered){
            if(!available.has(room))continue;
            const input=toggle(list,preview['name/'+room]||'Чат '+room.slice(-6));
            input.dataset.transferRoom=room;input.checked=!draft.excluded.has(room);input.onchange=refresh;choices.set(room,input);
          }
          refresh();selection.append(list);form.append(selection,warning);
        }
        if(retained.length){
          const list=el('details');list.append(el('summary','Только на этом устройстве — '+retained.length));
          for(const item of retained)list.append(el('small',item.title+' · '+item.reason));
          list.append(el('small','При выходе из аккаунта эти записи будут удалены.'));list.id='keepLocal';form.append(list);
        }
        primary('Продолжить',advance);
      }else if(key==='name'){
        const name=bind(field('Имя','name','text','nickname',draft.name),'name');
        name.required=true;
        primary('Продолжить',()=>{draft.name=name.value.trim();if(!draft.name){name.focus();fail('INVALID_NAME');}advance();});
      }else if(key==='login'){
        const login=bind(loginField(),'login');login.value=draft.login;login.required=true;
        const checkLogin=registrationLogin(login,clean,detached);
        primary('Продолжить',async()=>{await checkLogin();draft.login=normalizedLogin(login);advance();});
      }else if(key==='password'){
        const one=bind(field('Пароль','newPassword','password','new-password',draft.password),'password');
        const two=bind(field('Повторите пароль','repeat','password','new-password',draft.repeat),'repeat');
        one.required=two.required=true;
        note('От 6 символов. Лучше использовать длинную уникальную фразу.');
        const l=el('label','','check'),visible=el('input');visible.type='checkbox';
        l.append(visible,'Показать пароль');form.append(l);
        visible.onchange=()=>{one.type=two.type=visible.checked?'text':'password';};
        primary('Продолжить',()=>{
          draft.password=one.value;draft.repeat=two.value;
          if(Array.from(draft.password).length<6)fail('PASSWORD_LENGTH');
          if(draft.password!==draft.repeat)fail('PASSWORD_MATCH');
          advance();
        });
      }else if(key==='recovery'){
        const l=el('label','Контрольный вопрос'),select=el('select');select.id='questionTemplate';
        const placeholder=new Option('Выберите вопрос','');placeholder.disabled=true;select.add(placeholder);
        for(const q of registrationQuestions)select.add(new Option(q,q));
        select.add(new Option('Свой вопрос','custom'));select.value=draft.template;l.append(select);form.append(l);
        const question=bind(field('Ваш вопрос','question','text','off',draft.question),'question');question.maxLength=100;
        const answer=bind(field('Секретный ответ','answer','password','off',draft.answer),'answer');
        const help=el('small','На новом устройстве понадобятся пароль и ответ. Короткий ответ ослабляет защиту переписки. Лучше длинная секретная фраза или резервный ключ.');
        form.append(help);
        const alternate=button('Использовать резервный ключ',()=>{draft.useKey=!draft.useKey;update();notice('');},'alternate206');
        function update(){
          select.disabled=draft.useKey;select.required=!draft.useKey;l.hidden=draft.useKey;
          question.disabled=draft.useKey||select.value!=='custom';question.required=!question.disabled;question.parentNode.hidden=question.disabled;
          answer.disabled=draft.useKey;answer.required=!draft.useKey;answer.parentNode.hidden=draft.useKey;
          help.hidden=draft.useKey;
          alternate.textContent=draft.useKey?'Использовать контрольный вопрос':'Использовать резервный ключ';
          // The extra key-confirmation step changes the real total.
          const order=steps(),i=order.indexOf(step);
          progress.setAttribute('aria-valuemax',String(order.length));progress.firstChild.textContent='Шаг '+(i+1)+' из '+order.length;
          bar.replaceChildren();for(let n=0;n<order.length;n++)bar.append(el('span','',n<=i?'complete':''));
        }
        select.onchange=()=>{draft.template=select.value;update();notice('');};
        update();
        primary('Продолжить',()=>{
          draft.template=select.value;draft.question=question.value;draft.answer=answer.value;
          if(!draft.useKey)validateChallenge();
          advance();
        });
      }else if(key==='avatar'){
        const holder=el('div','','registration-avatar206');
        const img=el('img');img.alt='Предпросмотр аватара';img.width=112;img.height=112;
        const initials=el('span',(Array.from(draft.name.trim())[0]||'?').toUpperCase());
        holder.append(img,initials);form.append(holder);
        const avatar=avatarField();avatar.parentNode.firstChild.textContent='Выбрать фотографию';
        function refresh(){img.hidden=!draft.avatar;initials.hidden=!!draft.avatar;if(draft.avatar)img.src=draft.avatar;else img.removeAttribute('src');}
        refresh();
        avatar.onchange=()=>run(async()=>{
          const file=avatar.files[0];if(!file)return;
          try{const image=await photo(file);draft.avatar=image.thumbnail;draft.original206=image.original206;refresh();}catch(e){avatar.value='';throw e;}
        });
        primary(draft.useKey?'Продолжить':'Создать аккаунт',advance);
        button('Пропустить',()=>{draft.avatar=initialAvatar;draft.original206=undefined;return advance();},'alternate206');
      }else if(key==='backup'){
        if(!draft.backup)draft.backup=A.secret();
        const area=readOnly(draft.backup);area.setAttribute('aria-label','Резервный ключ');
        button('Скопировать ключ',async()=>{await navigator.clipboard.writeText(draft.backup);notice('Ключ скопирован',true);});
        const l=el('label','','check'),saved=el('input');saved.type='checkbox';saved.required=true;saved.id='keySaved';
        l.append(saved,'Я сохранил ключ в безопасном месте');form.append(l);
        primary('Создать аккаунт',finish);
      }
      const focus=form.querySelector('input:not([type=checkbox]):not([type=file]):not([readonly]):not([disabled]),select:not([disabled])');
      if(focus)focus.focus({preventScroll:true});
    }
    function validateChallenge(){
      const phrase=draft.answer.normalize('NFKC').trim().replace(/\s+/gu,' ');
      const prompt=(draft.template==='custom'?draft.question:draft.template).trim();
      if(!phrase||phrase===draft.password.normalize('NFKC').trim())fail('INVALID_ANSWER');
      if(!prompt||prompt.length>100||/[\x00-\x1f]/.test(prompt)||prompt.toLowerCase()===phrase.toLowerCase()||
          prompt.includes(draft.password)||(phrase.length>=3&&prompt.toLowerCase().includes(phrase.toLowerCase())))fail('INVALID_QUESTION');
      return {phrase,prompt};
    }
    async function finish(){
      C.checkGuest(localStorage,before);
      const pass=draft.password,user=draft.login;
      let source;
      try{({source}=await verifyRegistrationLogin(user,clean,detached));}
      catch(e){if(['USERNAME_TAKEN','LOGIN_PROOF','USERNAME_INVALID','LEGACY_CHANGED'].includes(e.message))show('login');throw e;}
      const {data,rooms,selected,localOnly}=A.selectRegistration(plan||{data:preview,rooms:[]},[...draft.excluded]);
      data.nick=draft.name;data.avatar=draft.avatar;
      const raw=A.secret();
      let challenge,backup=draft.backup;
      if(!draft.useKey){
        const {phrase,prompt}=validateChallenge();
        challenge={question:prompt,salt:A.secret()};
        backup=await A.answerKey(phrase,challenge.salt);
      }
      const wrapped=await A.seal(backup,'recovery/'+user,raw);
      C.checkGuest(localStorage,before);
      if(empty&&!await unused())fail('LEGACY_CHANGED');
      const fresh=clean||detached?await A.api('fresh'):null;
      if(fresh)data.id=fresh.principal;
      let groupUpgrade230;
      if(!fresh){
        try{groupUpgrade230=await window.FPGroupCrypto230?.prepareAccountUpgrade(raw);}catch(e){if(guest.groups230||!['GROUP_AUTH_REQUIRED'].includes(e.message))throw Error('GROUP_IDENTITY_MIGRATION_REQUIRED');}
      }
      const vault=await A.seal(raw,A.vaultContext(data.id),data);
      if(vault.length>750000)fail('BIG');
      const recovery=await A.proof(backup);
      C.checkGuest(localStorage,before);
      let result;
      try{
        result=await A.api('register',{principal:data.id,ticket:fresh?.ticket,source:fresh?source:undefined,proof,rooms,selected,groupUpgrade230,login:user,name:data.nick,password:pass,
          challenge,recovery,vault,wrapped,publishedPhoto:data.avatar,original206:draft.original206,label:label()});
      }catch(e){if(['USERNAME_TAKEN','LOGIN_PROOF','USERNAME_INVALID','PROFILE_MISMATCH'].includes(e.message))show('login');throw e;}
      try{
        C.checkGuest(localStorage,before);
        await A.remember(result,raw,false,{before,clean,localOnly});
      }catch(e){await A.api('logout').catch(()=>{});throw e;}
      if(clean)await Promise.all([clearGuestCaches(),A.api('finish-clean').catch(()=>{})]);
      location.replace('/');
    }
    show(steps()[0]);
  }
  function ensureEmpty(){
    if(!A.read(A.ID)||A.read(A.MARK)||guest?.registered)return;
    if(guestSummary().present)fail('CONFLICT');
  }
  async function accept(result,raw){
    try{
      if((A.read(A.MARK)&&A.read(A.MARK)!==result.account)||
          (guest?.registered&&A.read(A.ID)!==result.principal))fail('CONFLICT');
      const saved=(await A.parked204()).available.find(x=>x.record.account===result.account);
      if(saved){
        // One local slot per account. Discard only this duplicate fresh session.
        await A.api('logout',{session:result.session});
        await A.resumePark204(saved);location.replace('/');return;
      }
      await A.remember(result,raw,true);
    }catch(e){await A.api('logout',{session:result.session}).catch(()=>{});throw e;}
    location.replace('/');
  }
  async function passkey(action,values){
    const opts=await A.api('passkey/options',{action,...values});
    const lib=window.SimpleWebAuthnBrowser;
    const response=await (action==='register'?lib.startRegistration:lib.startAuthentication)({optionsJSON:opts.options});
    return A.api('passkey/verify',{id:opts.id,response});
  }
  function login(){
    screen('Войти в FPChat','Подтвердите вход с другого устройства или используйте способ, выбранный при регистрации.');
    const name=loginField(),pass=passwordField();
    if(!window.PublicKeyCredential)note('Ключи доступа требуют поддержки WebAuthn. Можно войти по паролю или QR-коду.');
    name.required=true;pass.required=true;
    primary('Войти',async()=>{
      ensureEmpty();
      const ticket=await A.api('login',{login:name.value,password:pass.value});
      await pair(ticket,name.value);
    });
    if(window.PublicKeyCredential)button('Войти с ключом доступа',async()=>{
      ensureEmpty();await pair(await passkey('login',{login:name.value}),name.value);
    });
    button('Войти по QR-коду',()=>pair());button('Забыли пароль?',reset,'',foot);
    if(!A.read(A.MARK)){
      backTo(backFromGuest);
      if(!guest?.registered)guestLink205();
      if(!A.read(A.ID))button('Создать аккаунт',()=>location.replace('/account?mode=register'),'',foot);
      void A.store('park-list').then(rows=>{
        if(name.isConnected&&rows.some(x=>x?.record?.session&&x.snapshot))button('Другие аккаунты',()=>accounts204(false),'',foot);
      }).catch(()=>{});
    }
    else button('Удалить локальную копию',async()=>{
      if(confirm('Удалить сохранённые на этом устройстве чаты и ключи? Записи, сохранившиеся только здесь, будут потеряны.'))await clearLocal();
    },'danger',foot);
  }
  function reset(){
    screen('Восстановить доступ','Только для аккаунтов с резервным ключом. Ответ на контрольный вопрос не сбрасывает пароль. Все сеансы завершатся. Ключи доступа сохранятся только у сотрудников.');
    const name=loginField(),backup=field('Резервный ключ','recovery','password'),password=newPassword();
    primary('Восстановить аккаунт',async()=>{
      ensureEmpty();
      const key=backup.value.trim();
      const result=await A.api('reset',{login:name.value,password:password(),recovery:await A.proof(key),label:label()});
      await accept(result,await A.open(key,'recovery/'+result.login,result.wrapped));
    });
    backTo(login);
  }
  async function pair(ticket,user){
    ensureEmpty();
    const {id,poll}=ticket||await A.api('pair'),transport=A.secret(),code='FPCHAT200.'+id+'.'+transport;
    screen('Войти по QR-коду','На своём устройстве откройте Настройки → Устройства → Подключить новое устройство.');
    await library('qrcode');
    const qr=window.qrcode(0,'M');qr.addData(code);qr.make();
    const image=el('img','','qr');image.src=qr.createDataURL(5,4);image.alt='QR-код для подключения устройства';form.append(image);
    const wait=el('p',ticket?'Запрос действует до трёх минут.':'QR-код обновляется автоматически.','wait204');form.append(wait);
    let active=true,timer,checking=false,queuedKey,scanned=false;
    const refresh=async()=>{
      if(!active)return;active=false;clearTimeout(timer);
      if(!ticket)await run(()=>pair());else{login();notice(messages.PAIR_EXPIRED);}
    };
    stop=()=>{active=false;clearTimeout(timer);};
    async function claim(key){
      if(!active)return;
      if(checking){if(key)queuedKey=key;return;}
      checking=true;clearTimeout(timer);
      try{
        const reply=await A.api('claim',{id,poll,label:label(),recovery:key?await A.proof(key):undefined});
        if(!active){if(!reply.waiting)await A.api('logout',{session:reply.session}).catch(()=>{});return;}
        if(reply.waiting){
          if(reply.status==='scanned'&&!scanned){
            scanned=true;image.hidden=true;wait.textContent='Подтвердите вход на своём устройстве';
            const spin=el('div','','spinner204');wait.before(spin);
          }
          return;
        }
        active=false;
        const raw=reply.sealed?await A.open(transport,'pair/'+id,reply.sealed):await A.open(key,'recovery/'+reply.login,reply.wrapped);
        await accept(reply,raw);
      }catch(e){
        if(!active)return;
        if(e.message==='PAIR_EXPIRED'){await refresh();return;}
        if(e.message==='PAIR_REJECTED'){active=false;clearTimeout(timer);screen('Вход отклонён','Новое устройство не получило доступ.');button('Попробовать снова',()=>pair(),'primary');backTo(login);return;}
        if(ticket?.challenge&&e.message==='RECOVERY')notice(messages.ANSWER);
        else error(e);
      }finally{
        checking=false;
        if(active&&queuedKey){const next=queuedKey;queuedKey=null;await claim(next);}
        else if(active)timer=setTimeout(()=>claim(),1000);
      }
    }
    if(ticket?.challenge){
      const {question,salt}=ticket.challenge;
      const answer=field(question,'answer','password','off');answer.required=true;
      primary('Открыть чаты',async()=>{await claim(await A.answerKey(answer.value,salt));});
      form.prepend(answer.parentNode,form.querySelector('[type=submit]'));
    }else if(ticket){
      const backup=field('Или введите резервный ключ','recovery','password');backup.required=true;
      primary('Открыть чаты',()=>claim(backup.value.trim()));
    }
    timer=setTimeout(()=>claim(),1000);
    backTo(async()=>{active=false;clearTimeout(timer);await A.api('pair/cancel',{id,poll}).catch(()=>{});login();},'Отменить вход');
  }
  function authorize(){
    screen('Подключить устройство','Сканируйте QR-код только на своём новом устройстве.');
    const video=el('video');video.playsInline=true;video.muted=true;video.hidden=true;form.append(video);
    let stream,live=true,frameTimer,scanning=false;
    const stopStream=()=>{clearTimeout(frameTimer);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;video.hidden=true;};
    stop=()=>{live=false;stopStream();};
    async function inspectCode(code){
      const parts=/^FPCHAT200\.([\w-]{43})\.([\w-]{43})$/.exec(code);
      if(!parts)fail('INVALID_PAIR');
      stopStream();screen('Подключить устройство','Проверяем запрос…');spinner204('Получаем данные нового устройства');
      try{
        const info=await A.api('pair/inspect',{id:parts[1]});
        showApproval(parts[1],parts[2],info);
      }catch(e){authorize();throw e;}
    }
    function decodeImage(source,width,height){
      const canvas=el('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
      canvas.width=Math.min(1200,width);canvas.height=Math.max(1,Math.round(canvas.width*height/width));
      ctx.drawImage(source,0,0,canvas.width,canvas.height);
      const data=ctx.getImageData(0,0,canvas.width,canvas.height);
      return window.jsQR(data.data,data.width,data.height)?.data;
    }
    button('Сканировать QR-код',async()=>{
      if(scanning||stream)return;
      await library('jsqr');scanning=true;
      try{
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}});
        if(!live){stopStream();return;}
        video.srcObject=stream;video.hidden=false;await video.play();
        function frame(){
          if(!live||!stream)return;
          if(video.readyState>=2&&video.videoWidth){
            const code=decodeImage(video,video.videoWidth,video.videoHeight);
            if(code?.startsWith('FPCHAT200.')){stopStream();void run(()=>inspectCode(code));return;}
          }
          frameTimer=setTimeout(frame,160);
        }
        frameTimer=setTimeout(frame,160);
      }finally{scanning=false;}
    },'primary');
    const file=field('Или выберите фото QR-кода','qrFile204','file');file.accept='image/*';
    file.onchange=()=>run(async()=>{
      if(!file.files[0])return;
      await library('jsqr');const url=URL.createObjectURL(file.files[0]),img=new Image();
      try{img.src=url;await img.decode();await inspectCode(decodeImage(img,img.naturalWidth,img.naturalHeight)||'');}
      finally{URL.revokeObjectURL(url);}
    });
    backTo(devices);
  }
  function showApproval(id,transport,info){
    const sec=info.security204;
    const deny=async()=>{await A.api('pair/reject',{id}).catch(e=>{if(e.message!=='PAIR_EXPIRED')throw e;});await devices();notice('Вход отклонён',true);};
    async function approve(proof){
      // The server checks the session, expiry and second factor before making
      // the pre-existing encrypted vault handoff available to the recipient.
      await A.sync();
      const device=await A.device();
      await A.api('authorize',{id,...proof,sealed:await A.seal(transport,'pair/'+id,device.raw)});
      await devices();notice('Подключение подтверждено',true);
      const timer=setTimeout(()=>{if(!busy)run(devices);},1800);stop=()=>clearTimeout(timer);
    }
    const biometric=sec.biometric&&window.PublicKeyCredential?async()=>{
      const grant=await passkey('approve204',{id});await approve({approval:grant.approval});
    }:null;
    const showPin=()=>pinPad('Подтвердите вход','Введите PIN-код FPChat.',approve,()=>showApproval(id,transport,info),biometric,{pinLocked:sec.pinLocked});
    screen('Подтвердите вход','Разрешить вход в аккаунт @'+info.login+'?');
    const dev=info.device;
    row(dev.os+' · '+dev.browser,'Новое устройство');
    let region='Недоступно';
    if(dev.country)try{region=new Intl.DisplayNames(['ru'],{type:'region'}).of(dev.country);}catch{}
    row('Местоположение',region==='Недоступно'?region:region+' · приблизительно');
    note('Проверьте устройство. Данные о браузере и местоположении могут быть неточными.');
    row('Время запроса',stamp(dev.created));
    if(!sec.hasPin&&!biometric)note('Настройте PIN-код в разделе «Безопасность», затем отсканируйте новый QR-код.');
    else if(sec.pinLocked&&!biometric)note(messages.PIN_LOCKED);
    else button('Подтвердить вход',async()=>{
      if(biometric){try{await biometric();return;}catch(e){if(!sec.hasPin||sec.pinLocked)throw e;showPin();notice(faceID208?'Face ID не подтверждён. Введите PIN-код.':'Биометрия не подтверждена. Введите PIN-код.');return;}}
      showPin();
    },'primary');
    button('Отклонить',deny,'danger');
    if(!sec.hasPin&&!biometric||sec.pinLocked&&!biometric)button('Открыть безопасность',async()=>{await deny();await security();});
    backTo(deny,'Отмена');
  }
  function roles(){
    screen('Роли аккаунтов','Введите точный логин. Роль не предоставляет доступа к переписке.');
    const name=loginField();name.required=true;
    primary('Найти аккаунт',async()=>{
      const result=await A.api('roles/read',{login:name.value});
      const t=result.target;
      screen('@'+t.login,'Текущая роль — '+t.label);
      const pass=passwordField();
      for(const role of result.roles)if(role.key!==t.role)button('Назначить · '+role.label,async()=>{
        if(!confirm('Назначить @'+t.login+' роль «'+role.label+'»?'))return;
        await A.api('roles/write',{login:t.login,role:role.key,previous:t.role,password:pass.value});
        roles();notice('Роль изменена',true);
      });
      backTo(roles);
    });
    backTo(home);
  }
  function staff(){
    screen('Управление аккаунтами','Введите точный логин для проверки обращения. Содержание переписки недоступно.');
    const login=loginField();login.required=true;
    primary('Открыть карточку',async()=>{
      const {target:t}=await A.api('support/read',{login:login.value});
      const has=permission=>meta.access.permissions.includes(permission);
      screen('@'+t.login,t.label+' · '+t.devices+' сеанс(а)');
      note('Регистрация · '+stamp(t.created));
      if(t.blockedUntil)note(t.blockedUntil===Number.MAX_SAFE_INTEGER?'Бессрочная блокировка':'Блокировка до '+stamp(t.blockedUntil));
      if(has('audit.check'))button('Проверить событие',()=>audit(t));
      if(has('support.assist'))button('Помощь с восстановлением',()=>{
        screen('Помощь с восстановлением','Попросите владельца подключить устройство по QR-коду или выбрать «Восстановить доступ» на экране входа.');
        note('Не запрашивайте пароль, QR-код или резервный ключ. Журнал не подтверждает владение аккаунтом.');
        backTo(staff);
      });
      if(has('block.temporary')){
        const password=passwordField();
        const change=async(hours,text)=>{
          if(!confirm(text+' для @'+t.login+'?'))return;
          await A.api('moderation/block',{login:t.login,password:password.value,hours});
          staff();notice('Ограничения обновлены',true);
        };
        const opts=t.blockedUntil?[[0,'Снять блокировку']]:[[1,'Блокировка на час'],[24,'Блокировка на сутки'],[168,'Блокировка на неделю']];
        if(!t.blockedUntil&&has('block.permanent'))opts.push([-1,'Бессрочная блокировка']);
        if(t.blockedUntil!==Number.MAX_SAFE_INTEGER||has('block.permanent')){
          for(const [hours,text] of opts)button(text,()=>change(hours,text),'danger');
        }
        if(has('sessions.revoke'))button('Завершить все сеансы',async()=>{
          if(!confirm('Отключить устройства @'+t.login+'?'))return;
          await A.api('moderation/revoke',{login:t.login,password:password.value});staff();notice('Сеансы завершены',true);
        },'danger');
      }
      backTo(staff);
    });
    backTo(home);
  }
  function audit(t){
    screen('Проверка события','@'+t.login+' · За последние 24 часа. Сама проверка также попадёт в журнал.');
    const ticket=field('Номер обращения','ticket');ticket.inputMode='numeric';ticket.pattern='[0-9]{1,16}';ticket.required=true;
    const label=el('label','Событие'),select=el('select');
    for(const [key,text] of Object.entries({claim:'Вход с нового устройства',login:'Подтверждение паролем',logout:'Выход',revoke:'Отключение сеанса',
      'revoke-others':'Отключение других сеансов',reset:'Восстановление доступа',password:'Смена пароля',authorize:'Подтверждение QR',
      vault:'Сохранение зашифрованной копии','roles/write':'Смена роли','passkey/verify':'Подтверждение ключа доступа',
      'moderation/block':'Изменение блокировки','moderation/revoke':'Отключение администратором'})){
      const o=el('option',text);o.value=key;select.append(o);
    }
    label.append(select);form.append(label);
    primary('Запустить проверку',async()=>{
      const x=await A.api('audit/check',{login:t.login,ticket:ticket.value,action:select.value});
      notice(({confirmed:'Событие подтверждено',insufficient:'Недостаточно данных',not_confirmed:'Событие не подтверждено'})[x.result],true);
    });backTo(staff);
  }
  function announcement(){
    screen('Системное объявление','Сообщение получат все зарегистрированные аккаунты.');
    const area=el('textarea');area.required=true;area.maxLength=500;area.setAttribute('aria-label','Текст объявления');form.append(area);
    const pass=passwordField();
    primary('Отправить',async()=>{
      if(!confirm('Отправить системное объявление всем аккаунтам?'))return;
      const r=await A.api('announcement',{text:area.value,password:pass.value});await home();notice('Получателей · '+r.count,true);
    });backTo(home);
  }
  async function devices(selected=null){
    const info=await A.sync();
    screen(selected?'Устройство':'Устройства','Завершение сеанса отключит устройство от сервера. Уже сохранённые на нём данные могут остаться.');
    A.presentDevices(info,{
      heading:text=>form.append(el('h2',text)),note,
      row:(title,detail,activity)=>{const r=row(title,detail);r.firstChild.append(el('small',activity));return r;},
      button,authorize,reload:devices,host:form,selected,openDetails:devices,current:()=>!disposed&&form.isConnected&&info.account===A.read(A.MARK)
    });
    if(selected)backTo(devices);
  }
  const securityBack=()=>embedded?embedded.onBack():fromSettings?location.replace('/?settings=main'):fromProfile?returnToProfile():home();
  const delays210=[[0,'Безлимит'],[30,'30 секунд'],[60,'1 минута'],[300,'5 минут'],[900,'15 минут']];
  const delayLabel210=value=>delays210.find(([v])=>v===value)?.[1]||'Безлимит';
  const keyCount210=n=>n+' '+(n%100>=11&&n%100<=14?'ключей':n%10===1?'ключ':n%10>=2&&n%10<=4?'ключа':'ключей');
  async function securityInfo210(){
    // A fresh server snapshot is required after a write (sync() may share
    // an already running vault request).
    const info=await A.api('me');
    if(info.account!==A.read(A.MARK))fail('SESSION_REQUIRED');
    A.securitySettings204(info.security204);
    return info;
  }
  function securityScreen210(title,summary=''){
    screen(title,summary);form.classList.add('security210');
  }
  function group210(title){
    if(title)form.append(el('h2',title,'security210-heading'));
    const group=el('div','','security210-group');form.append(group);return group;
  }
  function glyph210(kind){
    const paths={
      lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
      face:'<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3M8 10h.01M16 10h.01M12 10v3m-4 2c2 3 6 3 8 0"/>',
      key:'<circle cx="8" cy="8" r="4"/><path d="m11 11 9 9m-3-3 3-3m-6 0 3-3"/>',
      next:'<path d="m9 5 7 7-7 7"/>',check:'<path d="m5 12 4 4 10-10"/>',
      more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
      close:'<path d="m6 6 12 12M18 6 6 18"/>',plus:'<path d="M12 5v14M5 12h14"/>',
      edit:'<path d="m14 5 5 5M4 20l1-5L16 4a2 2 0 0 1 4 4L9 19z"/>',
      trash:'<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>'
    };
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    // Only fixed, locally defined icon paths; no user text is interpolated.
    svg.innerHTML=paths[kind]||paths.key;
    return svg;
  }
  function menuRow210(group,title,action,{icon='',value='',switchValue,disabled=false,selected}={}){
    const b=button('',action,'security210-row',group);
    if(icon){const badge=el('span','','security210-icon '+icon);badge.append(glyph210(icon));b.append(badge);}
    b.append(el('span',title,'security210-label'));
    if(value)b.append(el('span',value,'security210-value'));
    if(switchValue!==undefined){
      b.setAttribute('role','switch');b.setAttribute('aria-checked',String(switchValue));b.setAttribute('aria-label',title);
      b.append(el('span','','security210-switch'));
    }else if(selected!==undefined){
      b.setAttribute('role','radio');b.setAttribute('aria-checked',String(selected));b.setAttribute('aria-label',title);
      if(selected){const check=el('span','','security210-check');check.append(glyph210('check'));b.append(check);}
    }else{const next=el('span','','security210-next');next.append(glyph210('next'));b.append(next);}
    b.disabled=disabled;return b;
  }
  function proof210(sec,title,summary,action,back){
    const biometric=sec.biometric&&window.PublicKeyCredential?async()=>{
      const grant=await passkey('security204',{});await action({approval:grant.approval});
    }:null;
    if(sec.hasPin){
      pinPad(title,summary,action,back,biometric,{pinLocked:sec.pinLocked});return;
    }
    securityScreen210(title,'Введите пароль аккаунта.');
    const pass=passwordField();pass.required=true;
    primary('Продолжить',()=>action({password:pass.value}));
    backTo(back);
  }
  function configure204(sec,values,{reset=false,returnTo=security,cancelTo=returnTo,unlock=false}={}){
    const initial=!sec.hasPin||reset;
    const title=reset?'Восстановление PIN-кода':values.nextPin===true?(initial?'Настроить PIN-код':'Сменить PIN-код'):'Подтвердите изменение';
    async function save(proof,nextPin){
      const payload={...values,...proof,reset};
      if(nextPin!==undefined)payload.nextPin=nextPin;
      const result=await A.api('security204/config',payload);
      A.securitySettings204(result.security204);A.markUnlocked204();
      if(unlock||mode==='unlock'){location.replace(A.lockReturn209());return;}
      await returnTo();notice('Настройки сохранены',true);
    }
    function chooseNew(proof,back){
      const choose=()=>pinPad('Новый PIN-код','Придумайте PIN-код из четырёх цифр.',async({pin})=>{
        if(/^(\d)\1{3}$/.test(pin)||['1234','4321','0123','3210','1122','1212','2580','0000'].includes(pin))fail('PIN_WEAK');
        pinPad('Повторите PIN-код','Введите те же четыре цифры.',async({pin:repeat})=>{
          if(repeat!==pin){choose();notice('PIN-коды не совпадают. Попробуйте ещё раз.');return;}
          if(proof){
            try{await save(proof,pin);}catch(e){if(['CREDENTIALS','STEP_UP','RETRY'].includes(e.message)){back();error(e);return;}throw e;}
          }else proof210(sec,title,'Подтвердите изменение текущим PIN-кодом.',p=>save(p,pin),choose);
        },choose,null);
      },back,null);
      choose();
    }
    if(values.nextPin===true){
      if(initial){
        const ask=()=>{
          securityScreen210(title,'Подтвердите аккаунт текущим паролем.');
          const pass=passwordField();pass.required=true;
          primary('Продолжить',async()=>{const {setupProof}=await A.api('security204/prepare-pin',{password:pass.value,reset});pass.value='';chooseNew({setupProof},ask);});
          backTo(cancelTo);
        };ask();
      }else chooseNew(null,cancelTo);
    }else proof210(sec,title,'Подтвердите действие текущим PIN-кодом.',p=>save(p),cancelTo);
  }
  async function enrollBiometric204(sec,{enable=false,returnTo=security}={}){
    securityScreen210(enable?bioLabel208:'Добавить ключ доступа','Подтвердите аккаунт паролем. Системный способ проверки выбирает устройство.');
    const pass=passwordField();pass.required=true;
    primary('Подключить',async()=>{
      const password=pass.value;
      await passkey('register',{password});
      if(!enable){await returnTo();notice('Ключ добавлен',true);return;}
      const activate=async proof=>{
        const result=await A.api('security204/config',{biometric:true,...proof});
        A.securitySettings204(result.security204);A.markUnlocked204();
        await returnTo();notice(faceID208?'Face ID подключён':'Биометрия подключена',true);
      };
      if(sec.hasPin)proof210(sec,'Подтвердите изменение','Ключ добавлен. Подтвердите включение текущим PIN-кодом.',activate,returnTo);
      else await activate({password});
    });backTo(returnTo);
  }
  async function autoLock210(){
    const {security204:sec}=await securityInfo210();
    securityScreen210('Автоблокировка','Блокировать приложение после указанного времени бездействия.');
    const group=group210('Время бездействия');group.setAttribute('role','radiogroup');group.setAttribute('aria-label','Автоблокировка');
    for(const [value,label] of delays210)menuRow210(group,label,()=>value===sec.timeout?security():configure204(sec,{timeout:value,...(value>0?{appLock:true}:{})},{cancelTo:autoLock210}),{selected:value===sec.timeout});
    backTo(security);
  }
  async function keys210(){
    const info=await securityInfo210();
    securityScreen210('Данные '+(faceID208?'Face ID':'биометрии'),'Ключи доступа аккаунта. Названия можно менять; данные лица или отпечатка здесь не хранятся.');
    const group=group210('Ключи доступа');let openMenu=null;
    const closeMenu=()=>{if(openMenu){openMenu.menu.hidden=true;openMenu.trigger.setAttribute('aria-expanded','false');openMenu=null;}};
    for(const key of info.passkeys){
      const entry=el('div','','security210-key-entry'),line=el('div','','security210-key-row');
      const avatar=el('span','','security210-icon face');avatar.append(glyph210('face'));
      const copy=el('div','','security210-key-copy');copy.append(el('b',key.name),el('small','Добавлен '+stamp(key.created)));
      line.append(avatar,copy);entry.append(line);group.append(entry);
      const trigger=el('button','','security210-icon-button');trigger.type='button';trigger.setAttribute('aria-label','Действия: '+key.name);trigger.setAttribute('aria-expanded','false');trigger.append(glyph210('more'));line.append(trigger);
      const remove=()=>removeKey210(key);
      const cross=button('',remove,'security210-icon-button danger',line);cross.setAttribute('aria-label','Удалить: '+key.name);cross.append(glyph210('close'));
      const menu=el('div','','security210-key-menu');menu.hidden=true;entry.append(menu);
      const rename=button('Изменить название',()=>renameKey210(key),'security210-menu-item',menu);rename.prepend(glyph210('edit'));
      const del=button('Удалить',remove,'security210-menu-item danger',menu);del.prepend(glyph210('trash'));
      trigger.onclick=()=>{if(busy)return;const wasOpen=openMenu?.trigger===trigger;closeMenu();if(!wasOpen){menu.hidden=false;trigger.setAttribute('aria-expanded','true');openMenu={menu,trigger};}};
    }
    if(!info.passkeys.length)group.append(el('p','Нет сохранённых ключей доступа.','security210-empty'));
    if(window.PublicKeyCredential)menuRow210(group,'Добавить ключ доступа',()=>enrollBiometric204(info.security204,{returnTo:keys210}),{icon:'plus'});
    const outside=e=>{if(openMenu&&!openMenu.menu.contains(e.target)&&!openMenu.trigger.contains(e.target))closeMenu();};
    const escape=e=>{if(e.key==='Escape'&&openMenu){e.preventDefault();closeMenu();}};
    document.addEventListener('click',outside);document.addEventListener('keydown',escape);
    stop=()=>{document.removeEventListener('click',outside);document.removeEventListener('keydown',escape);};
    backTo(()=>openMenu?closeMenu():security());
  }
  function renameKey210(key){
    securityScreen210('Изменить название','Название ключа видно на всех устройствах аккаунта.');
    const name=field('Название ключа','keyName210','text', 'off',key.name);name.required=true;
    primary('Сохранить',async()=>{if(!name.value.trim())fail('KEY_NAME');await A.api('passkey/rename',{id:key.id,name:name.value});await keys210();notice('Название изменено',true);});
    backTo(keys210);
  }
  function removeKey210(key){
    securityScreen210('Удалить ключ доступа?','«'+key.name+'» будет удалён из аккаунта на всех устройствах. Подтвердите пароль.');
    const pass=passwordField();pass.required=true;
    primary('Удалить',async()=>{
      await A.api('passkey/remove',{id:key.id,password:pass.value});await keys210();notice('Ключ удалён',true);
    });form.querySelector('button.primary').classList.add('security210-danger-primary');
    backTo(keys210,'Отмена');
  }
  function passwordChange210(){
    securityScreen210('Смена пароля','Шаг 1 · Подтвердите текущий пароль.');
    const pass=passwordField();pass.required=true;
    primary('Продолжить',async()=>{
      const {flow,security204:sec}=await A.api('password/start',{password:pass.value});
      pass.value='';
      const cancel=async()=>{await A.api('password/cancel',{flow}).catch(()=>{});passwordChange210();};
      function next(){
        securityScreen210('Новый пароль','Последний шаг · Придумайте новый пароль.');
        const password=newPassword();
        note('После изменения пароля все остальные устройства будут отключены. Чаты и история сохранятся.');
        primary('Сменить пароль',async()=>{
          try{await A.api('password',{flow,next:password()});}
          catch(e){if(e.message==='PASSWORD_STEP'){await cancel();error(e);return;}throw e;}
          await security();notice('Пароль изменён',true);
        });backTo(cancel);
      }
      async function verify(proof){
        try{await A.api('password/confirm',{flow,...proof});}
        catch(e){if(e.message==='PASSWORD_STEP'){await cancel();error(e);return;}throw e;}
        next();
      }
      if(!sec.hasPin&&!sec.biometric){next();return;}
      const biometric=sec.biometric&&window.PublicKeyCredential?async()=>{
        const grant=await passkey('password210',{flow});await verify({approval:grant.approval});
      }:null;
      if(sec.hasPin)pinPad('Подтвердите личность','Шаг 2 · Введите PIN-код FPChat.',verify,cancel,biometric,{pinLocked:sec.pinLocked});
      else{
        securityScreen210('Подтвердите личность','Шаг 2 · Подтвердите системную проверку.');
        if(biometric)primary('Подтвердить через '+bioLabel208,biometric);else note('Системная проверка недоступна на этом устройстве.');
        backTo(cancel);
      }
    });backTo(security);
  }
  async function security(){
    const info=await securityInfo210(),sec=info.security204;
    securityScreen210('Безопасность');
    const protection=group210('Защита приложения');
    menuRow210(protection,'Защита PIN-кодом',()=>configure204(sec,sec.appLock?{appLock:false,timeout:0}:sec.hasPin?{appLock:true}:{nextPin:true,appLock:true}),{icon:'lock',switchValue:sec.appLock});
    if(sec.hasPin){
      menuRow210(protection,'Сменить PIN-код',()=>configure204(sec,{nextPin:true}));
      menuRow210(protection,'Автоблокировка',autoLock210,{value:delayLabel210(sec.timeout),disabled:!sec.appLock});
      menuRow210(protection,'Забыли PIN-код?',()=>configure204(sec,{nextPin:true},{reset:true}));
    }
    if(sec.hasPin&&!sec.appLock)note('PIN-код сохранён для подтверждения входа по QR-коду.');
    const bio=group210(bioLabel208);
    menuRow210(bio,bioLabel208,()=>sec.biometric?configure204(sec,{biometric:false}):info.passkeys.length?configure204(sec,{biometric:true}):enrollBiometric204(sec,{enable:true}),{icon:'face',switchValue:sec.biometric,disabled:!sec.biometric&&!window.PublicKeyCredential});
    menuRow210(bio,'Данные '+(faceID208?'Face ID':'биометрии'),keys210,{value:keyCount210(info.passkeys.length)});
    if(!window.PublicKeyCredential)note('Системная проверка недоступна в этом браузере.');
    const account=group210('Защита аккаунта');
    menuRow210(account,'Сменить пароль',passwordChange210,{icon:'key'});
    backTo(securityBack);
  }
  async function unlock204({autoBiometric=true}={}){
    const {security204:sec}=await A.api('me');
    if(!sec.appLock){A.securitySettings204(sec);A.markUnlocked204();location.replace(A.lockReturn209());return;}
    const finish=async proof=>{await A.api('security204/unlock',proof);A.markUnlocked204();location.replace(A.lockReturn209());};
    const bio=sec.biometric&&window.PublicKeyCredential?async()=>{const g=await passkey('unlock204',{});await finish({approval:g.approval});}:null;
    pinPad('FPChat защищён','Введите PIN-код для доступа к приложению.',finish,()=>unlock204({autoBiometric:false}),bio,{autoBiometric,pinLocked:sec.pinLocked});
    if(sec.pinLocked)notice(messages.PIN_LOCKED);
    button('Восстановить PIN-код',()=>configure204(sec,{nextPin:true},{reset:true,returnTo:()=>unlock204({autoBiometric:false}),unlock:true}),'',foot);
  }
  async function accounts204(auto=false){
    const {local,available}=await A.parked204();
    const signed=!!A.read(A.MARK);
    async function resume(saved){
      if(A.read(A.MARK)){
        await A.stagePark204();await clearGuestCaches();
      }
      else {if(guest?.registered&&A.read(A.ID)!==saved.record.principal)fail('CONFLICT');ensureEmpty();}
      try{await A.resumePark204(saved);location.replace('/');}
      catch(e){await accounts204(false);throw e;}
    }
    if(auto&&!signed&&available.length===1){await resume(available[0]);return;}
    if(!signed&&!available.length&&!local.length){if(auto)location.replace('/account?mode=login');else login();return;}
    if(auto&&!signed){location.replace('/account?mode=accounts');return;}
    screen('Аккаунты','Выберите один из ранее авторизованных аккаунтов.');
    if(signed)row(A.read(A.NICK)||'Текущий аккаунт','Сейчас используется');
    for(const saved of available)if(saved.record.account!==A.read(A.MARK)){
      const r=row(saved.nick,'@'+saved.record.login);
      button('Переключиться',()=>resume(saved),'',r);
    }
    if(local.length>available.length)note('Некоторые сохранённые сеансы завершены. Их локальные копии сохранены.');
    if(signed)button('Добавить аккаунт',async()=>{
      if(!confirm('Сохранить текущую сессию и добавить другой аккаунт?'))return;
      await A.stagePark204();await clearGuestCaches();location.replace('/account?mode=login');
    },'primary');
    else button('Войти в другой аккаунт',login,'primary');
    if(signed)backTo(returnToProfile);else guestLink205();
  }
  async function logout(){
    if(embedded){A.navigateAccount204('/account?mode=logout&from=profile');return;}
    const info=await A.sync();
    screen('Выйти из аккаунта?','Другие устройства останутся авторизованными. Синхронизированные чаты и контакты сохранятся.');
    if(info.localCount)note('Только на этом устройстве — '+info.localCount+'. Эти записи не входят в копию аккаунта и будут удалены при выходе.');
    button('Выйти',async()=>{
      if(info.localCount&&!confirm('Удалить локальные записи и выйти?'))return;
      await A.api('logout',{session:info.session});
      await A.store('clear');A.clearProfile204();await clearGuestCaches();
      guest={registered:false,canEnroll:false};await accounts204(true);
    },'danger');
    backTo(fromProfile?returnToProfile:home,'Отмена');
  }
  async function clearLocal(){
    await A.store('clear');A.clearProfile204();await clearGuestCaches();
    location.replace('/account?mode=login');
  }
  async function clearGuestCaches(){
    try{
      const reg=await navigator.serviceWorker?.getRegistration('/');
      await (await reg?.pushManager?.getSubscription())?.unsubscribe();
      for(const n of await reg?.getNotifications()||[])n.close();
      for(const k of await caches.keys())if(k.startsWith('fpchat-media-'))await caches.delete(k);
    }catch{}
  }
  function avatarSettings(){
    const done=fromProfile?returnToProfile:home;
    screen('Аватар','Первое фото видят собеседники. При замене сохраняются выбранные настройки конфиденциальности.');
    const file=avatarField();
    primary('Сохранить',async()=>{
      if(!file.files[0])return;
      const image=await photo(file.files[0]);
      await A.api('avatar-photo201',{photo:image.thumbnail,original206:image.original206});
      localStorage.setItem(A.AVATAR,image.thumbnail);
      await A.sync();await done();
    });
    if(A.read(A.AVATAR))button('Удалить аватар',async()=>{
      await A.api('avatar-photo201',{photo:''});
      localStorage.removeItem(A.AVATAR);await A.sync();await done();
    },'danger');
    backTo(done);
  }
  async function home(){
    meta=await A.sync();
    screen('@'+meta.login,A.read(A.NICK)+' · '+meta.access.label);
    const id=el('details');id.append(el('summary','ID аккаунта'),el('small',meta.account));form.append(id);
    if(meta.access.level&&!meta.staffUnlocked){
      if(meta.passkeys.length)button('Открыть управление',()=>{
        screen('Подтвердите доступ','Для служебных действий нужны пароль и ключ доступа. Подтверждение действует 5 минут в этом сеансе.');
        const pass=passwordField();pass.required=true;
        primary('Подтвердить ключом доступа',async()=>{
          await passkey('elevate',{password:pass.value});await home();
        });backTo(home);
      });
      else note('Для служебных действий добавьте ключ доступа в разделе «Безопасность».');
    }
    if(meta.staffUnlocked&&meta.access.permissions.includes('accounts.read'))button('Управление аккаунтами',staff);
    if(meta.staffUnlocked&&['moderator','admin','owner'].includes(meta.access.role))button('Модерация стикеров',()=>window.FPExpressions221?.moderation());
    if(meta.staffUnlocked&&meta.access.permissions.includes('announcements.send'))button('Системное объявление',announcement);
    if(!fromProfile)button('Безопасность',security);
    if(meta.staffUnlocked&&meta.access.permissions.includes('accounts.roles.read'))button('Роли аккаунтов',roles);
    if(!fromProfile)button('Изменить аватар',avatarSettings);
    if(meta.conflicts?.length){
      const names=A.json('fpchat:room-names',{});
      const detail=el('details');detail.open=true;
      detail.append(el('summary','Различаются данные чатов · '+meta.conflicts.length));
      for(const id of meta.conflicts)detail.append(el('p',String(names[id]||'Чат')+' · '+id.slice(-6)));
      detail.append(el('small','Эти чаты не синхронизируются. Обе версии сохранены. Не выходите из аккаунта и не очищайте данные устройства.'));
      form.append(detail);
      button('Открыть чаты',()=>embedded?embedded.openChats():location.replace('/'));
    }else if(meta.localCount)note('Только на этом устройстве — '+meta.localCount+'. Эти записи не входят в копию аккаунта.');
    else note('Чаты синхронизированы · '+new Date().toLocaleTimeString('ru-RU'));
    button('Выйти на этом устройстве',logout,'danger',foot);
  }
  function detach(){
    screen('Подтвердите вход заново','На этом устройстве остался сеанс без локального ключа. Завершите его и подтвердите новый вход.');
    button('Завершить этот сеанс',async()=>{
      await A.api('logout');location.reload();
    });
  }
  async function currentSession205(){
    return A.api('me').catch(e=>{if(e.message==='SESSION_REQUIRED')return null;throw e;});
  }
  async function loadGuest205(){
    if(!A.read(A.ID))localStorage.setItem(A.ID,crypto.randomUUID());
    if(!A.read(A.NICK))localStorage.setItem(A.NICK,'Гость-'+(10000+crypto.getRandomValues(new Uint32Array(1))[0]%90000));
    try{guest=await A.api('guest',{principal:A.read(A.ID),savedRooms:[...A.savedCodes().keys()]});}
    catch(e){if(e.message==='ALREADY_SIGNED_IN'){detach();return false;}throw e;}
    return true;
  }
  async function continueGuest205(){
    if(!A.read(A.ID)){
      if(await currentSession205())return detach();
      if(!await loadGuest205())return;
    }
    location.replace('/');
  }
  function guestLink205(){
    const a=link('Продолжить как гость','/');
    if(!A.read(A.ID))a.onclick=e=>{e.preventDefault();run(async()=>{
      if(await A.emptyBrowser205())return continueGuest205();
      location.assign('/');
    });};
  }
  function welcome205(){
    enteredWelcome205=true;
    screen('FPChat','Войдите в аккаунт или начните пользоваться FPChat как гость.');
    form.classList.add('welcome205');
    button('Войти в аккаунт',()=>beginWelcome205('login'),'primary');
    button('Войти по QR-коду',()=>beginWelcome205('qr'));
    button('Создать аккаунт',()=>beginWelcome205('register'));
    button('Продолжить как гость',()=>beginWelcome205('guest'),'guest205');
  }
  async function beginWelcome205(action){
    // No account operations or credential collection before a secure context
    // and the existing exclusive profile lock. Insecure public entry may show
    // the welcome screen, but never submit login credentials on that origin.
    if(!window.isSecureContext){
      if(location.protocol==='http:'&&location.hostname==='fpchat.ru'){
        const url=new URL(location.href);url.protocol='https:';location.replace(url.href);return;
      }
      notice('Для входа откройте FPChat по защищённому адресу HTTPS.');return;
    }
    const lock=window.FPProfileLock195;
    if(lock.freezeRecord()||!await lock.acquire('exclusive')||lock.freezeRecord()){
      notice(navigator.locks?messages.PROFILE_BUSY:'Браузер не поддерживает безопасную работу с профилем. Откройте FPChat в поддерживаемом браузере.');return;
    }
    // Recheck after obtaining the lock; another tab could have populated the
    // shared storage while this read-only welcome screen was displayed.
    if(!await A.emptyBrowser205()){location.replace('/account?mode=accounts');return;}
    if(await currentSession205())return detach();
    guest={registered:false,canEnroll:false};
    if(action==='login')return login();
    if(action==='qr')return pair();
    if(!await loadGuest205())return;
    if(action==='guest'){location.replace('/');return;}
    return register();
  }
  async function init(){
    if(window.FPAppearance215)window.FPAppearance215.refresh();
    else {const theme=A.read('fpchat:theme');document.documentElement.classList.toggle('dark',theme==='dark'||(!theme||theme==='auto')&&matchMedia('(prefers-color-scheme:dark)').matches);document.querySelector('meta[name="theme-color"]')?.setAttribute('content',document.documentElement.classList.contains('dark')?'#162337':'#f6f9fd');}
    if((!mode||mode==='welcome')&&await A.emptyBrowser205())return welcome205();
    if(!await window.FPProfileLock195.acquire('exclusive')||window.FPProfileLock195.freezeRecord()){
      if(await A.emptyBrowser205())return welcome205();
      screen('Профиль занят','Закройте другие вкладки FPChat на этом устройстве и повторите попытку.');
      button('Повторить',()=>location.reload());return;
    }
    if(localStorage.getItem(C.JOURNAL)!==null)C.rollback(localStorage);
    await A.recoverPark204();A.consumeNavigation204();
    if(A.read(A.MARK)&&A.shouldLock204()){await unlock204();return;}
    if(A.read(A.MARK)){
      if(mode!=='unlock')A.armLock204();
      try{
        if(mode==='devices'){if(params.get('action')==='authorize'){await A.sync();authorize();}else await devices();}
        else if(mode==='security')await security();
        else if(mode==='logout')await logout();
        else if(mode==='accounts')await accounts204();
        else if(mode==='unlock')await unlock204();
        else if(mode==='avatar'){await A.sync();avatarSettings();}
        else await home();
        return;
      }catch(e){
        if(!['SESSION_REQUIRED','LOCKED','DECRYPT'].includes(e.message))throw e;
        if(e.message!=='SESSION_REQUIRED'&&await A.api('me').catch(()=>null))return detach();
        $('back').hidden=true;login();notice('Для доступа к профилю подтвердите вход заново.');return;
      }
    }
    if(!A.read(A.ID)&&['login','accounts','locked','welcome'].includes(mode)){
      // A logout does not silently create a new guest identity.
      guest={registered:false,canEnroll:false};
      if(await A.api('me').catch(e=>{if(e.message==='SESSION_REQUIRED')return null;throw e;}))return detach();
      if(mode==='accounts'||mode==='welcome')await accounts204();else login();
      return;
    }
    if(!await loadGuest205())return;
    if(guest.registered||mode==='login')login();
    else if(mode==='devices'){guestDevices();if(params.get('action')==='pair')await run(()=>pair());}
    else if(mode==='register')await register();
    else guestHome();
  }
  function goBack(){
    if(disposed||busy)return false;
    if(backLink.onclick){backLink.click();return true;}
    if(embedded){embedded.onBack();return true;}
    if(backLink.hidden)return false;
    backLink.click();return true;
  }
  function dispose(){if(disposed)return;disposed=true;stop();stop=()=>{};form.replaceChildren();foot.replaceChildren();}
  async function initEmbedded(){
    if(!A.read(A.MARK)||A.shouldLock204())throw Error('LOCKED');
    // Only operations that don't switch or replace the local profile may
    // run inside the app's existing shared lock. Sign-in, logout, account
    // switch, profile restore/migration stay in the exclusive document.
    if(mode==='security')await security();
    else if(mode==='avatar'){await A.sync();if(!disposed)avatarSettings();}
    else if(mode==='manage')await home();
    else if(mode==='devices'&&params.get('action')==='authorize'){await A.sync();if(!disposed)authorize();}
    else throw Error('INVALID');
  }
  if(embedded){
    initEmbedded().catch(e=>{
      if(disposed)return;
      if(e.message==='SESSION_REQUIRED'||e.message==='LOCKED'||e.message==='DECRYPT'){
        location.replace('/account?mode='+ (A.shouldLock204()?'unlock':'locked'));return;
      }
      screen('Аккаунт','Не удалось открыть раздел. Локальные данные сохранены.');error(e);button('Повторить',initEmbedded);
    });
  }else{
    window.addEventListener('pagehide',()=>stop());
    window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
    window.FPStandaloneBack209?.install({root:document.querySelector('main'),allowed:()=>!busy&&!backLink.hidden,version:()=>screenVersion209,back:goBack});
    init().catch(e=>{screen('Аккаунт','Не удалось открыть профиль. Локальные данные сохранены.');error(e);button('Повторить',()=>location.reload());});
  }
  return Object.freeze({goBack,dispose});
  }
  window.FPAccountUI209=Object.freeze({mount(host,options){
    host.innerHTML='<nav hidden><a id="back" href="#" aria-label="Назад"><span>Назад</span></a></nav><div id="hero" hidden><img width="68" height="68" alt=""></div><h1 id="title" hidden>Аккаунт</h1><p id="summary">Загрузка…</p><form id="content"></form><p id="status" role="alert"></p><footer id="footer"></footer>';
    return createAccountUI209(host,options);
  }});
  if(document.body?.classList.contains('fp-account-glass202'))createAccountUI209();
})();
