(()=>{
  'use strict';
  const A=window.FPAccount200,C=window.FPDomainMigrationContract195;
  const $=id=>document.getElementById(id),form=$('content'),foot=$('footer'),status=$('status');
  const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;};
  const params=new URLSearchParams(location.search),mode=params.get('mode');
  const fromProfile=params.get('from')==='profile';
  const returnToProfile=()=>location.replace('/?settings=profile');
  if(mode==='devices'||fromProfile){
    const back=$('back'),title=mode==='devices'?'Настройки':'Профиль';
    back.href=mode==='devices'?'/?settings=main':'/?settings=profile';
    back.setAttribute('aria-label','Назад · '+title);
    back.querySelector('span').textContent=title;
  }
  let stop=()=>{},busy=false,guest,meta,submit;
  const messages={
    LAST_KEY:'Сначала добавьте второй ключ доступа для служебного аккаунта.',
    STEP_UP:'Вернитесь в аккаунт и подтвердите доступ к управлению паролем и ключом доступа.',
    ACCOUNT_BLOCKED:'Доступ к аккаунту приостановлен.',LAST_ADMIN:'Нельзя снять роль последнего администратора.',
    AUDIT_INTEGRITY:'Проверка журнала не пройдена. Результат недоступен.',NO_SESSION:'Этот сеанс уже завершён.',
    ALREADY_SIGNED_IN:'Устройство уже авторизовано. Вернитесь в настройки аккаунта.',
    PASSWORD_LENGTH:'Пароль должен содержать от 12 до 256 символов.',PASSWORD_MATCH:'Пароли не совпадают.',
    USERNAME_INVALID:'Используйте от 5 до 32 латинских букв, цифр или знак подчёркивания. Некоторые имена зарезервированы.',
    USERNAME_TAKEN:'Этот логин занят.',PROFILE_MISMATCH:'Для переноса используйте текущий @username.',
    GUEST_PROOF:'Не удалось подтвердить владение гостевым профилем. Откройте исходный браузер с кодами чатов. Профиль не изменён.',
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
    if(busy)return;busy=true;notice('');
    form.setAttribute('aria-busy','true');
    try{await fn();}catch(e){error(e);}
    finally{busy=false;form.removeAttribute('aria-busy');}
  }
  function screen(title,summary){
    stop();stop=()=>{};submit=null;
    $('title').textContent=title;$('summary').textContent=summary;
    form.replaceChildren();foot.replaceChildren();notice('');
    const img=$('hero').querySelector('img');
    img.src=A.read(A.MARK)&&A.read(A.AVATAR)||'/icons/icon-192x192.png';
    window.scrollTo(0,0);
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
  function newPassword(){
    const one=field('Новый пароль','newPassword','password','new-password');
    note('Не менее 12 символов. Используйте уникальную парольную фразу.');
    const two=field('Повторите пароль','repeat','password','new-password');
    return ()=>{
      if(one.value.length<12)fail('PASSWORD_LENGTH');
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
  const backTo=(fn,label='Назад')=>button(label,fn,'',foot);
  function link(label,href){const a=el('a',label);a.href=href;foot.append(a);}
  async function library(path){
    if(document.querySelector('script[data-lib="'+path+'"]'))return;
    await new Promise((ok,no)=>{
      const script=el('script');script.src='/account-assets/'+path+'.js';script.dataset.lib=path;
      script.onload=ok;script.onerror=()=>{script.remove();no(Error('NETWORK'));};document.head.append(script);
    });
  }
  const stamp=ts=>new Date(ts).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
  const label=()=>A.platform()+' · '+(/Edg\//.test(navigator.userAgent)?'Edge':/Firefox/.test(navigator.userAgent)?'Firefox':/Chrome|CriOS/.test(navigator.userAgent)?'Chrome':'Safari');
  async function photo(file){
    if(!file)return '';
    if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>12*1024*1024)fail('BIG');
    const img=new Image(),url=URL.createObjectURL(file);
    try{
      img.src=url;await img.decode();
      const canvas=el('canvas');canvas.width=canvas.height=192;
      const w=img.naturalWidth,h=img.naturalHeight,side=Math.min(w,h);
      canvas.getContext('2d').drawImage(img,(w-side)/2,(h-side)/2,side,side,0,0,192,192);
      return canvas.toDataURL('image/jpeg',.8);
    }finally{URL.revokeObjectURL(url);}
  }
  function avatarField(){
    const a=field('Аватар · по желанию','avatar','file');
    a.accept='image/png,image/jpeg,image/webp';return a;
  }
  function guestDevices(){
    screen('Устройства','Сейчас вы используете гостевой профиль. Для синхронизации чатов на нескольких устройствах нужен аккаунт.');
    if(guest.canEnroll)button('Создать аккаунт',register,'primary');
    button('Войти в аккаунт',login,guest.canEnroll?'':'primary');
    button('Войти по QR-коду',()=>pair());
    form.append(el('h2','Текущее устройство'));
    row(label(),'Гостевой профиль');
  }
  function backFromGuest(){
    if(mode==='devices')return guestDevices();
    if(fromProfile)return returnToProfile();
    guestHome();
  }
  function guestHome(){
    screen('Ваш FPChat','Создайте аккаунт для синхронизации чатов на разных устройствах.');
    if(!guest.registered&&guest.canEnroll)button('Создать аккаунт',register,'primary');
    else if(!guest.registered)note(messages.GUEST_PROOF);
    button('Войти в аккаунт',login);
    button('Войти по QR-коду',()=>pair());
    button('Восстановить доступ',reset);
    link('Резервная копия профиля','/profile-transfer');
    if(!guest.registered)link('Продолжить как гость','/');
  }
  async function register(manualCode=''){
    if(!guest.canEnroll){guestHome();fail('GUEST_PROOF');}
    const initial=C.snapshot(localStorage);
    let plan;
    try{plan=await A.prepareRegistration(guest,manualCode);}
    catch(e){
      if(!guest.room||!['ANCHOR_MISSING','GUEST_PROOF'].includes(e.message))throw e;
      screen('Подтвердите гостевой профиль','Введите сохранённый код восстановления чата '+guest.room+'. Он нужен для подтверждения доступа. Никому не отправляйте этот код.');
      const code=field('Код восстановления чата','roomCode','password');
      code.required=true;
      primary('Продолжить',()=>register(code.value.trim().toUpperCase()));
      if(manualCode)notice('Не удалось подтвердить доступ. Проверьте код чата.');
      backTo(backFromGuest);return;
    }
    const {data,proof,rooms,retained}=plan,localCount=retained.length;
    const count=Object.keys(data).filter(k=>k.startsWith('listed/')).length;
    screen('Создать аккаунт',count||localCount?'Чатов для переноса — '+count+'. Сообщения останутся на месте.':'Телефон и почта не нужны. По логину вас смогут найти, если разрешён поиск.');
    if(rooms.length)note('Привяжем подтверждённые старые чаты к аккаунту. Ваши права в них сохранятся.');
    if(localCount){
      const list=el('details');
      list.append(el('summary','Только на этом устройстве — '+localCount));
      for(const item of retained)list.append(el('small',item.title+' · '+item.reason));
      form.append(list);
      note('Эти записи не попадут в аккаунт и будут удалены при выходе.');
      const keep=el('input'),l=el('label','','check');
      keep.type='checkbox';keep.id='keepLocal';keep.required=true;
      l.append(keep,'Понимаю, что эти записи останутся только здесь');form.append(l);
      try{C.capture(localStorage);link('Резервная копия профиля','/profile-transfer');}
      catch{note('Полную копию профиля сейчас сохранить нельзя. Не очищайте данные приложения.');}
    }
    const login=loginField();login.value=guest.username;login.readOnly=!!guest.username;
    const name=field('Отображаемое имя','name','text','nickname',/^Гость-/.test(data.nick)?'':data.nick);
    name.required=true;login.required=true;
    const avatar=avatarField(),password=newPassword();
    primary('Продолжить',async()=>{
      const pass=password(),user=login.value.trim().replace(/^@/,'').toLowerCase();
      if(!/^[a-z0-9_]{5,32}$/.test(user))fail('USERNAME_INVALID');
      if(!name.value.trim())return name.focus();
      data.nick=name.value.trim();data.avatar=await photo(avatar.files[0]);
      const raw=A.secret(),backup=A.secret();
      const vault=await A.seal(raw,A.vaultContext(data.id),data);
      if(vault.length>750000)fail('BIG');
      const wrapped=await A.seal(backup,'recovery/'+user,raw);
      screen('Сохраните резервный ключ','Он нужен при потере всех устройств. Сохраните его отдельно от пароля. Никому не отправляйте этот ключ.');
      const area=readOnly(backup);area.setAttribute('aria-label','Резервный ключ');
      button('Скопировать ключ',async()=>{await navigator.clipboard.writeText(backup);notice('Ключ скопирован',true);});
      const l=el('label','','check'),saved=el('input');saved.type='checkbox';saved.required=true;
      l.append(saved,'Я сохранил ключ в безопасном месте');form.append(l);
      primary('Создать аккаунт',async()=>{
        const recovery=await A.proof(backup),latest=C.snapshot(localStorage);
        if(latest.size!==initial.size||[...latest].some(([key,v])=>initial.get(key)!==v))fail('LEGACY_CHANGED');
        const result=await A.api('register',{principal:data.id,proof,rooms,login:user,name:data.nick,password:pass,
          recovery,vault,wrapped,label:label()});
        try{await A.remember(result,raw,false);}
        catch(e){await A.api('logout').catch(()=>{});throw e;}
        location.replace('/');
      });
      backTo(register,'Изменить данные');
    });backTo(backFromGuest);
  }
  function ensureEmpty(){
    const id=A.read(A.ID),d=A.json('fpchat:active-chats',[]);
    if(A.read(A.MARK)||guest?.registered)return;
    if(d.length||Object.keys(localStorage).some(k=>k.startsWith('fpchat:room:'))||
       Object.keys(A.json('fpchat:chat-request-pending-rooms:v1',{})).length||
       guest?.username||id&&!/^Гость-\d{5}$/.test(A.read(A.NICK)||''))fail('CONFLICT');
  }
  async function accept(result,raw){
    try{
      if((A.read(A.MARK)&&A.read(A.MARK)!==result.account)||
          (guest?.registered&&A.read(A.ID)!==result.principal))fail('CONFLICT');
      await A.remember(result,raw,true);
    }catch(e){await A.api('logout').catch(()=>{});throw e;}
    location.replace('/');
  }
  async function passkey(action,values){
    const opts=await A.api('passkey/options',{action,...values});
    const lib=window.SimpleWebAuthnBrowser;
    const response=await (action==='register'?lib.startRegistration:lib.startAuthentication)({optionsJSON:opts.options});
    return A.api('passkey/verify',{id:opts.id,response});
  }
  function login(){
    screen('Войти в FPChat','На новом устройстве понадобится подтверждение с другого устройства или резервный ключ.');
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
    if(!A.read(A.MARK))backTo(backFromGuest);
    else button('Удалить локальную копию',async()=>{
      if(confirm('Удалить сохранённые на этом устройстве чаты и ключи? Записи, сохранившиеся только здесь, будут потеряны.'))await clearLocal();
    },'danger',foot);
  }
  function reset(){
    screen('Восстановить доступ','Понадобится резервный ключ аккаунта. Все сеансы завершатся. Ключи доступа сохранятся только у сотрудников.');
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
    screen('Подтвердите вход','На доверенном устройстве откройте Настройки → Устройства → Подключить новое устройство. Код действует 3 минуты.');
    await library('qrcode');
    const qr=window.qrcode(0,'M');qr.addData(code);qr.make();
    const image=el('img','','qr');image.src=qr.createDataURL(5,4);image.alt='Код подключения устройства';
    form.append(image);
    const details=el('details');details.append(el('summary','Показать код для ручного ввода'));
    const area=readOnly(code);details.append(area);form.append(details);
    let active=true,timer,checking=false;
    stop=()=>{active=false;clearTimeout(timer);};
    async function claim(key){
      if(!active||checking)return;
      checking=true;clearTimeout(timer);
      try{
        const reply=await A.api('claim',{id,poll,label:label(),recovery:key?await A.proof(key):undefined});
        if(reply.waiting)return;
        if(!active){await A.api('logout').catch(()=>{});return;}
        active=false;
        const raw=reply.sealed?await A.open(transport,'pair/'+id,reply.sealed):
          await A.open(key,'recovery/'+reply.login,reply.wrapped);
        await accept(reply,raw);
      }catch(e){if(e.message==='PAIR_EXPIRED')active=false;error(e);}
      finally{checking=false;if(active)timer=setTimeout(()=>claim(),2000);}
    }
    if(ticket){
      const backup=field('Или введите резервный ключ','recovery','password');backup.required=true;
      primary('Открыть чаты',()=>claim(backup.value.trim()));
    }
    timer=setTimeout(()=>claim(),1800);backTo(login,'Отменить вход');
  }

  function authorize(){
    screen('Подключить устройство','Сканируйте код только со своего экрана. Устройство получит доступ к истории и сможет отправлять сообщения от вашего имени.');
    const video=el('video');video.playsInline=true;video.muted=true;video.hidden=true;form.append(video);
    let stream,live=true;
    stop=()=>{live=false;stream?.getTracks().forEach(t=>t.stop());video.srcObject=null;video.hidden=true;};
    const scan=button('Сканировать QR-код',async()=>{
      await library('jsqr');
      if(stream)return;
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}});
      if(!live){stopStream();return;}
      video.srcObject=stream;video.hidden=false;await video.play();
      const canvas=el('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
      function frame(){
        if(!live)return;
        if(video.readyState>=2&&video.videoWidth){
          canvas.width=Math.min(720,video.videoWidth);canvas.height=canvas.width*video.videoHeight/video.videoWidth;
          ctx.drawImage(video,0,0,canvas.width,canvas.height);
          const data=ctx.getImageData(0,0,canvas.width,canvas.height);
          const qr=window.jsQR(data.data,data.width,data.height);
          if(qr?.data?.startsWith('FPCHAT200.')){code.value=qr.data;stopStream();scan.hidden=true;pass.focus();return;}
        }
        setTimeout(frame,160);
      }
      frame();
    });
    const stopStream=stop;
    const code=field('Код подключения','pairCode');code.maxLength=128;code.required=true;
    const pass=passwordField();pass.required=true;
    primary('Разрешить доступ',async()=>{
      const parts=/^FPCHAT200\.([\w-]{43})\.([\w-]{43})$/.exec(code.value.trim());
      if(!parts)fail('INVALID_PAIR');
      if(!confirm('Разрешить этому устройству читать ваши чаты и писать от вашего имени?'))return;
      await A.sync();
      const id=parts[1],device=await A.device();
      await A.api('authorize',{id,password:pass.value,sealed:await A.seal(parts[2],'pair/'+id,device.raw)});
      await devices();
      notice('Подключение подтверждено',true);
      // The other device exchanges its one-time ticket on a two-second poll.
      // Refresh this screen once after that exchange, unless the user moved on.
      const timer=setTimeout(()=>{if(!busy)run(devices);},3000);
      stop=()=>clearTimeout(timer);
    });
    backTo(devices);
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
  async function devices(){
    const info=await A.sync();
    screen('Устройства','Завершение сеанса отключит устройство от сервера. Уже сохранённые на нём данные могут остаться.');
    button('Подключить новое устройство',authorize,'primary');
    if(info.localCount)note('Только на этом устройстве — '+info.localCount+'. На новое устройство эти записи не перенесутся.');
    form.append(el('h2','Текущее устройство'));
    const ordered=info.devices.slice().sort((a,b)=>Number(b.id===info.session)-Number(a.id===info.session));
    for(const [i,d] of ordered.entries()){
      if(i===1)form.append(el('h2','Другие активные сеансы'));
      const here=info.session===d.id;
      const r=row(d.label,'Вход · '+stamp(d.created));
      r.firstChild.append(el('small','Активность · '+stamp(d.seen)));
      if(!here)button('Отключить',async()=>{
        if(!confirm('Завершить сеанс «'+d.label+'»?'))return;
        await A.api('revoke',{session:d.id});await devices();
      },'danger',r);
    }
    if(ordered.length>1)button('Завершить все остальные сеансы',async()=>{
      if(!confirm('Отключить все устройства, кроме текущего?'))return;
      await A.api('revoke-others');await devices();
    },'danger');
  }
  async function security(){
    const info=await A.sync();
    screen('Безопасность','Ключ доступа позволяет подтвердить вход через устройство. Для переноса истории нужен резервный ключ или доверенное устройство.');
    const pass=passwordField();
    for(const key of info.passkeys){
      const r=row('Ключ доступа',stamp(key.created));
      button('Убрать',async()=>{
        if(!confirm('Удалить ключ доступа из аккаунта?'))return;
        await A.api('passkey/remove',{id:key.id,password:pass.value});await security();
      },'danger',r);
    }
    if(window.PublicKeyCredential)button('Добавить ключ доступа',async()=>{
      await passkey('register',{password:pass.value});await security();notice('Ключ добавлен',true);
    });
    else note('Ключи доступа в этом браузере недоступны.');
    const password=newPassword();
    primary('Сменить пароль',async()=>{
      if(!confirm('Сменить пароль и завершить другие сеансы?'))return;
      await A.api('password',{password:pass.value,next:password()});
      if(fromProfile)await security();else await home();
      notice('Пароль изменён',true);
    });backTo(fromProfile?returnToProfile:home);
  }
  async function logout(){
    if(!confirm('Выйти из аккаунта и удалить локальную копию профиля? Для нового входа понадобится резервный ключ или другое подключённое устройство.'))return;
    const info=await A.sync();
    if(info.localCount&&!confirm('Только здесь сохранено записей — '+info.localCount+'. После выхода они будут удалены. Резервный ключ аккаунта их не восстановит. Удалить и выйти?'))return;
    await A.api('logout');
    await clearLocal();
  }
  async function clearLocal(){
    await A.store('clear');
    for(const k of Object.keys(localStorage))if(k.startsWith('fpchat:')||k==='lastSelectedRoomId')localStorage.removeItem(k);
    try{
      const reg=await navigator.serviceWorker?.getRegistration('/');
      await (await reg?.pushManager?.getSubscription())?.unsubscribe();
      for(const n of await reg?.getNotifications()||[])n.close();
      for(const k of await caches.keys())if(k.startsWith('fpchat-media-'))await caches.delete(k);
    }catch{}
    location.replace('/account?mode=login');
  }
  function avatarSettings(){
    const done=fromProfile?returnToProfile:home;
    screen('Аватар','Изображение будет видно в вашем профиле на ваших устройствах.');
    const file=avatarField();
    primary('Сохранить',async()=>{
      if(!file.files[0])return;
      localStorage.setItem(A.AVATAR,await photo(file.files[0]));
      await A.sync();await done();
    });
    if(A.read(A.AVATAR))button('Удалить аватар',async()=>{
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
    if(meta.staffUnlocked&&meta.access.permissions.includes('announcements.send'))button('Системное объявление',announcement);
    if(!fromProfile)button('Безопасность',security);
    if(meta.staffUnlocked&&meta.access.permissions.includes('accounts.roles.read'))button('Роли аккаунтов',roles);
    if(!fromProfile)button('Изменить аватар',avatarSettings);
    if(meta.localCount)note('Только на этом устройстве — '+meta.localCount+'. Эти записи не входят в копию аккаунта.');
    else note('Чаты синхронизированы · '+new Date().toLocaleTimeString('ru-RU'));
    button('Выйти на этом устройстве',logout,'danger',foot);
  }
  function detach(){
    screen('Подтвердите вход заново','На этом устройстве остался сеанс без доступного локального ключа. Для входа потребуется резервный ключ или другое доверенное устройство.');
    button('Завершить этот сеанс',async()=>{
      await A.api('logout');location.reload();
    });
  }
  async function init(){
    const theme=A.read('fpchat:theme');
    document.documentElement.classList.toggle('dark',theme==='dark'||(!theme||theme==='auto')&&matchMedia('(prefers-color-scheme:dark)').matches);
    if(!await window.FPProfileLock195.acquire('exclusive')||window.FPProfileLock195.freezeRecord()){
      screen('Профиль занят','Закройте другие вкладки FPChat на этом устройстве и повторите попытку.');
      button('Повторить',()=>location.reload());return;
    }
    if(localStorage.getItem(C.JOURNAL)!==null)C.rollback(localStorage);
    if(A.read(A.MARK)){
      try{
        if(mode==='devices')await devices();
        else if(mode==='security')await security();
        else if(mode==='avatar'){await A.sync();avatarSettings();}
        else await home();
        return;
      }catch(e){
        if(!['SESSION_REQUIRED','LOCKED','DECRYPT'].includes(e.message))throw e;
        if(e.message!=='SESSION_REQUIRED'&&await A.api('me').catch(()=>null))return detach();
        $('back').hidden=true;login();notice('Для доступа к профилю подтвердите вход заново.');return;
      }
    }
    if(!A.read(A.ID))localStorage.setItem(A.ID,crypto.randomUUID());
    if(!A.read(A.NICK))localStorage.setItem(A.NICK,'Гость-'+(10000+crypto.getRandomValues(new Uint32Array(1))[0]%90000));
    try{guest=await A.api('guest',{principal:A.read(A.ID)});}
    catch(e){if(e.message==='ALREADY_SIGNED_IN')return detach();throw e;}
    if(guest.registered||mode==='login')login();
    else if(mode==='devices')guestDevices();
    else if(mode==='register'&&guest.canEnroll)await register();
    else guestHome();
  }
  window.addEventListener('pagehide',()=>stop());
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  init().catch(e=>{screen('Аккаунт','Не удалось открыть профиль. Локальные данные сохранены.');error(e);button('Повторить',()=>location.reload());});
})();
