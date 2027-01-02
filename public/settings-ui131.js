/* Build 164: isolated Telegram-like settings UI over stable Build 129 mechanics. */
(() => {
  if (window.__fpSettings131LoaderStarted) return;
  window.__fpSettings131LoaderStarted = true;

  const release = window.FPBoot152?.version() || {version: '—', build: ''};
  const buildLabel = release.build ? `Build ${release.build}` : 'Build —';
  let attempts = 0;

  const boot = () => {
    const ready = typeof renderSettings === 'function'
      && typeof els !== 'undefined'
      && els?.content
      && document.getElementById('fpchat-settings-autosave-style');
    if (!ready) {
      if (attempts++ < 100) setTimeout(boot, 50);
      return;
    }
    if (window.__fpSettings131Installed) return;
    window.__fpSettings131Installed = true;

    const baseRenderSettings = renderSettings;
    let swipeCleanup = null;
    let currentPage = 'main';

    const icons = {
      devices200: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="3.5" width="20" height="14" rx="2.2"/><path d="M12 17.5V21M8 21h8M2 14h20"/></svg>',
      register: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="4"/><path d="M2 20a7 7 0 0 1 14 0m3-12v6m-3-3h6"/></svg>',
      login: '<svg viewBox="0 0 24 24"><path d="M13 4h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6M3 12h12m-5-5 5 5-5 5"/></svg>',
      avatar: '<svg viewBox="0 0 24 24"><path d="M9 4h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3Z"/><circle cx="12" cy="13" r="4"/></svg>',
      profile: '<svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0"/></svg>',
      notifications: '<svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/></svg>',
      privacy: '<svg viewBox="0 0 24 24"><path d="M12 3 5.5 5.8v5.1c0 4.3 2.6 8.2 6.5 10.1 3.9-1.9 6.5-5.8 6.5-10.1V5.8L12 3Z"/><rect x="9" y="10.5" width="6" height="4.8" rx="1.2"/><path d="M10.5 10.5V9a1.5 1.5 0 0 1 3 0v1.5"/></svg>',
      search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>',
      activity: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
      message: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 1-8 8 9 9 0 0 1-3.5-.7L4 20l1.3-4A8 8 0 1 1 20 11Z"/></svg>',
      blocked: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5.5 20a6.5 6.5 0 0 1 9.2-5.9M16.5 15.5l4 4M20.5 15.5l-4 4"/></svg>',
      appearance: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 9 9c0-.6-.5-1-1-1h-3.2a2.8 2.8 0 0 1-2.8-2.8V5c0-1.1-.9-2-2-2Z"/><path d="M7.5 10.5h.01M9.5 15h.01M6.5 14h.01"/></svg>',
      storage: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/></svg>',
      about: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 10v7M12 7h.01"/></svg>',
      back: '<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>',
      next: '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
      github: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0-2.85 17.54c.45.08.62-.2.62-.44v-1.73c-2.52.55-3.05-1.07-3.05-1.07-.41-1.05-1-1.33-1-1.33-.82-.56.06-.55.06-.55.91.06 1.39.94 1.39.94.81 1.38 2.12.98 2.64.75.08-.59.32-.98.57-1.21-2.01-.23-4.12-1-4.12-4.45 0-.98.35-1.79.93-2.42-.09-.23-.4-1.15.09-2.39 0 0 .76-.24 2.47.92A8.6 8.6 0 0 1 12 8.25a8.6 8.6 0 0 1 2.25.31c1.71-1.16 2.47-.92 2.47-.92.49 1.24.18 2.16.09 2.39.58.63.93 1.44.93 2.42 0 3.46-2.12 4.22-4.13 4.45.33.28.62.83.62 1.68v2.52c0 .24.17.52.62.44A9 9 0 0 0 12 3Z"/></svg>'
    };

    const themeValue = () => localStorage.getItem(STORAGE.theme) || 'auto';
    const themeLabel = () => ({ auto: 'Авто', light: 'Светлая', dark: 'Тёмная' }[themeValue()] || 'Авто');
    const notifLabel = () => state.notif?.enabled === false ? 'Выключены' : 'Включены';

    function settingsDeviceId() {
      try {
        if (typeof getOrCreateDeviceId === 'function') return String(getOrCreateDeviceId() || '').trim();
      } catch {}
      return String(localStorage.getItem('fpchat:device-id') || '').trim();
    }

    function settingsInitials(value) {
      // Build 200.6: единственная реализация инициалов — FPChatAvatars206.
      return window.FPChatAvatars206 ? window.FPChatAvatars206.initials(value) : String(value || 'FP').slice(0, 2).toUpperCase();
    }

    function header(title) {
      return `<div class="fp-settings131-header"><button class="fp-settings131-back" type="button" aria-label="Назад">${icons.back}</button><h2>${safeText(title)}</h2><span></span></div>`;
    }

    function mount(title, html, onBack) {
      swipeCleanup?.();
      els.content.innerHTML = `<div class="fp-settings131" data-page="${currentPage}">${header(title)}<div class="fp-settings131-body">${html}</div></div>`;
      const root = els.content.querySelector('.fp-settings131');
      root.querySelector('.fp-settings131-back').onclick = onBack;
      blockNativeLongPress(root);
      swipeCleanup = () => {};
      const body=root.querySelector('.fp-settings131-body');
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        body.animate?.([{opacity:.85,transform:'translateX(12px)'},{opacity:1,transform:'none'}],{duration:150,easing:'ease-out'});
      return root;
    }

    function row(page, icon, title, subtitle = '', value = '') {
      return `<button class="fp-settings131-row" type="button" data-open="${page}"><span class="fp-settings131-icon ${icon}">${icons[icon]}</span><span class="fp-settings131-copy"><b>${safeText(title)}</b>${subtitle ? `<small>${safeText(subtitle)}</small>` : ''}</span><span class="fp-settings131-value">${safeText(value)}</span><span class="fp-settings131-next">${icons.next}</span></button>`;
    }

    function renderMain() {
      currentPage = 'main';
      const root = mount('Настройки', `<div class="fp-settings131-group">
        ${row('profile', 'profile', 'Профиль', state.nick || '')}
        ${row('notifications', 'notifications', 'Уведомления', '', notifLabel())}
        ${row('privacy', 'privacy', 'Конфиденциальность')}
        ${localStorage.getItem('fpchat:account200')?row('security204','privacy','Безопасность'):''}
        ${row('appearance', 'appearance', 'Оформление', '', themeLabel())}
        ${row('stickers221', 'appearance', 'Стикеры и GIF')}
        ${row('devices200', 'devices200', 'Устройства')}
        ${row('storage', 'storage', 'Данные и кэш')}
        ${row('profile-backup', 'storage', 'Резервная копия профиля')}
        ${row('about', 'about', 'О приложении', 'FPChat', buildLabel)}
      </div>`, () => setView('chats'));
      window.FPProfiles206?.main(root,state.nick);
      root.querySelectorAll('[data-open]').forEach((el) => {
        el.onclick = () => {
          const page = el.dataset.open;
          if (page === 'security204') return renderAccount209('security','settings',renderMain);
          if (page === 'profile-backup') return location.assign('/profile-transfer?from=settings');
          openPage(page);
        };
      });
    }

    let accountUIAssets209=null;
    function loadAccountUI209(){
      if(accountUIAssets209)return accountUIAssets209;
      const suffix='?v='+encodeURIComponent(release.build||'230.0.19');
      const asset=(path,style=false)=>new Promise((resolve,reject)=>{
        const node=document.createElement(style?'link':'script');
        if(style){node.rel='stylesheet';node.href=path+suffix;}else node.src=path+suffix;
        node.onload=resolve;node.onerror=()=>{node.remove();reject(Error('asset'));};
        document.head.append(node);
      });
      accountUIAssets209=Promise.all([
        asset('/account-inline209.css',true),
        asset('/security210.css',true),
        window.SimpleWebAuthnBrowser?null:asset('/account-assets/webauthn.js'),
        window.FPAccountUI209?null:asset('/account200.js')
      ]).catch(error=>{accountUIAssets209=null;throw error;});
      return accountUIAssets209;
    }
    async function renderAccount209(mode,from,parent,action=''){
      currentPage=mode==='security'?'security204':mode==='devices'?'authorize209':mode;
      const title=mode==='security'?'Безопасность':mode==='avatar'?'Изменить аватар':mode==='devices'?'Подключить новое устройство':'Аккаунт';
      const root=mount(title,'<section class="fp-settings131-card fp-account209"><p>Загрузка…</p></section>',parent);
      const host=root.querySelector('.fp-account209'),back=root.querySelector('.fp-settings131-back');
      let controller=null,previousTitle='',screenVersion=0;
      try{
        await loadAccountUI209();
        if(!root.isConnected)return;
        controller=window.FPAccountUI209.mount(host,{
          route:{mode,from,action},onBack:()=>{if(root.isConnected)parent();},
          openChats:()=>{if(root.isConnected)setView('chats');},
          setBusy:value=>{if(root.isConnected)back.disabled=value;},
          onScreen:value=>{
            if(!root.isConnected)return;
            root.dataset.screen209=String(++screenVersion);
            root.style.transform='';root.style.opacity='';root.classList.remove('fp-settings131-anim');
            root.querySelector('.fp-settings131-header h2').textContent=value;
            els.content.scrollTop=0;
            if(previousTitle!==value&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
              host.animate?.([{opacity:.8,transform:'translateX(10px)'},{opacity:1,transform:'none'}],{duration:150,easing:'ease-out'});
            previousTitle=value;
          }
        });
        back.onclick=()=>controller.goBack();
        const observer=new MutationObserver(()=>{
          if(!root.isConnected){observer.disconnect();controller.dispose();}
        });
        observer.observe(els.content,{childList:true,subtree:true});
        swipeCleanup=()=>{observer.disconnect();controller.dispose();};
      }catch{
        if(root.isConnected){
          host.innerHTML='<p>Не удалось загрузить раздел.</p><button type="button" class="btn btn-primary">Повторить</button>';
          host.querySelector('button').onclick=()=>renderAccount209(mode,from,parent,action);
        }
      }
    }

    async function renderDevices(selected=null,previous=null) {
      currentPage = selected?'devices218-detail':'devices200';
      const account = window.FPAccount200, identity = account.read(account.MARK), principal = account.read(account.ID);
      let snapshot=null;
      const root = mount(selected?'Устройство':'Устройства', '<div class="fp-settings131-card fp-devices200" aria-busy="true"><p>Загрузка устройств…</p></div>', selected?()=>renderDevices(null,snapshot):renderMain);
      const host = root.querySelector('.fp-devices200');
      const current = () => root.isConnected && identity === account.read(account.MARK) && principal === account.read(account.ID);
      const element = (tag, text, parent = host) => {const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;};
      const heading = text => element('h3',text);
      const note = text => element('p',text);
      const status = document.createElement('p');status.setAttribute('role','status');
      let busy = false;
      const button = (text, action, style = '', parent = host) => {
        const b=element('button',text,parent);b.type='button';b.className='btn '+(style==='primary'?'btn-primary':'btn-secondary')+(style==='danger'?' fp-device-danger200':'');
        b.onclick=async()=>{
          if(busy||!current())return;
          busy=true;status.textContent='';
          for(const control of host.querySelectorAll('button'))control.disabled=true;
          try{await action();}catch(e){if(current())status.textContent=account.deviceError218(e);}
          finally{busy=false;if(current())for(const control of host.querySelectorAll('button'))control.disabled=false;}
        };
        return b;
      };
      const deviceRow = (title, detail, activity) => {
        const r=element('div','');r.className='fp-device-row200';element('b',title,r);element('p',detail,r);if(activity)element('p',activity,r);return r;
      };
      const enterAccount = (mode, action='') => {
        if(!current())return;
        if(identity&&mode==='devices'&&action==='authorize')return renderAccount209('devices','devices',renderDevices,'authorize');
        account.navigateAccount204('/account?mode='+mode+'&from=devices'+(action?'&action='+action:''));
      };
      try{
        // Navigation within a freshly loaded device list is read-only. Do
        // not repeat the whole encrypted vault merge for details and Back.
        // A new entry, an expired snapshot or a mutation still goes through sync.
        const reuse=identity&&previous?.identity===identity&&previous?.principal===principal&&Date.now()-previous.at<15000;
        const info=reuse?previous.info:identity?await account.sync():await account.api('guest',{principal,savedRooms:[...account.savedCodes().keys()]});
        if(identity)snapshot=reuse?previous:{identity,principal,at:Date.now(),info};
        if(!current())return;
        host.replaceChildren();
        if(identity){
          note('Завершение сеанса отключит устройство от сервера. Уже сохранённые на нём данные могут остаться.');
          account.presentDevices(info,{heading,note,row:deviceRow,button,authorize:()=>enterAccount('devices','authorize'),reload:next=>renderDevices(next),current,host,selected,openDetails:next=>renderDevices(next,snapshot)});
        }else{
          note('Для синхронизации чатов на нескольких устройствах нужен аккаунт.');
          if(!info.registered)button('Создать аккаунт',()=>enterAccount('register'),'primary');
          button('Войти в аккаунт',()=>enterAccount('login'),info.canEnroll?'':'primary');
          button('Войти по QR-коду',()=>enterAccount('devices','pair'));
          heading('Текущее устройство');deviceRow(account.deviceLabel(),'Гостевой профиль');
        }
        host.append(status);
      }catch{
        if(current()){host.replaceChildren();note('Не удалось загрузить устройства. Данные профиля сохранены.');button('Повторить',renderDevices);}
      }finally{if(current())host.removeAttribute('aria-busy');}
    }

    function renderProfile() {
      currentPage = 'profile';
      const signedIn = Boolean(localStorage.getItem('fpchat:account200'));
      const actions = signedIn
        ? row('avatar', 'avatar', 'Изменить аватар') +
          row('security', 'privacy', 'Безопасность', 'PIN-код, биометрия и пароль') +
          row('accounts', 'profile', 'Аккаунты на устройстве') +
          row('manage', 'profile', 'Управление аккаунтом', 'ID и роль') +
          row('logout', 'privacy', 'Выйти')
        : row('register', 'register', 'Создать аккаунт') +
          row('login', 'login', 'Войти в аккаунт', 'По паролю, ключу или QR-коду');
      const root = mount('Профиль', `
        <div class="fp-settings131-card"><label for="fpNick131">Имя</label>
          <input id="fpNick131" maxlength="48" value="${safeText(state.nick)}" autocomplete="nickname">
          <p>Изменения сохраняются автоматически.</p>
        </div>
        <div class="fp-settings131-group fp-profile-actions200">${actions}</div>`, renderMain);
      root.querySelectorAll('.fp-profile-actions200 [data-open]').forEach((el) => {
        el.setAttribute('aria-label', el.querySelector('b').textContent);
        const detail = el.querySelector('small');
        if (detail) {
          detail.id = 'fp-profile-detail-' + el.dataset.open;
          el.setAttribute('aria-describedby', detail.id);
        }
        if(el.dataset.open==='logout')el.classList.add('fp-logout204');
        el.onclick = () => {
          const mode=el.dataset.open;
          if(signedIn&&['security','avatar','manage'].includes(mode))return renderAccount209(mode,'profile',renderProfile);
          window.FPAccount200.navigateAccount204('/account?mode='+mode+'&from=profile');
        };
      });
      const input = root.querySelector('#fpNick131');
      input.oninput = () => {
        const value = input.value.trim();
        if (!value) return;
        state.nick = value;
        localStorage.setItem(STORAGE.nick, value);
      };
      input.onblur = () => { if (!input.value.trim()) input.value = state.nick; };
    }

    function renderNotifications() {
      currentPage = 'notifications';
      baseRenderSettings();
      const panel = els.content.querySelector('.panel');
      const section = [...(panel?.querySelectorAll('.settings-section') || [])]
        .find((el) => el.querySelector('h3')?.textContent?.trim() === 'Уведомления');
      if (!section) {
        mount('Уведомления', '<div class="fp-settings131-card"><p>Не удалось загрузить настройки уведомлений.</p></div>', renderMain);
        return;
      }
      section.remove();
      const root = mount('Уведомления', '<div id="fpNotifHost131"></div>', renderMain);
      root.querySelector('#fpNotifHost131').appendChild(section);
    }

    // One compact privacy index; retain the original server contracts and
    // existing controls inside their own one-level settings pages.
    const privacyPending217=new Map();
    const waitPrivacy217=key=>privacyPending217.get(key)||Promise.resolve();
    function queuePrivacy217(key,task) {
      const pending=waitPrivacy217(key).catch(()=>{}).then(task);
      privacyPending217.set(key,pending);
      void pending.catch(()=>{}).finally(()=>{if(privacyPending217.get(key)===pending)privacyPending217.delete(key);});
      return pending;
    }
    function renderPrivacy() {
      currentPage='privacy';
      const root=mount('Конфиденциальность',`<div class="fp-settings131-group fp-privacy217-index">
        ${row('privacy-discovery217','search','Поиск и запросы')}
        ${row('privacy-presence217','activity','Последняя активность')}
        ${row('privacy-photo217','avatar','Фотография профиля')}
        ${row('messages215','message','Сообщения')}
        ${row('blacklist','blocked','Чёрный список')}
      </div>`,renderMain);
      for(const button of root.querySelectorAll('[data-open]'))button.onclick=()=>openPage(button.dataset.open);
    }
    function privacyToggle217(id,title,hint) {
      return `<label class="fp-privacy155-option" for="${id}">
        <span class="fp-privacy155-copy"><b>${safeText(title)}</b><small>${safeText(hint)}</small></span>
        <span class="fp-privacy155-switch"><input id="${id}" type="checkbox" checked disabled><span class="fp-privacy155-track"></span></span>
      </label>`;
    }
    function renderPrivacyToggles217(kind) {
      const discovery=kind==='privacy-discovery217';
      currentPage=kind;
      const fields=discovery?[
        ['fpPrivacySearch155','allowUsernameSearch','Разрешить поиск по @username','Другие пользователи смогут находить ваш профиль по точному @username.'],
        ['fpPrivacyRequests155','allowChatRequests','Разрешить запросы на новый чат','Другие пользователи смогут отправлять вам запросы на новый приватный чат.']
      ]:[
        ['fpPrivacyOnline187','showOnlineStatus','Показывать статус онлайн/оффлайн','Если выключено, собеседник увидит только приблизительное время последней активности.'],
        ['fpPrivacyLastSeen187','showLastSeenExact','Показывать точное время посещения','Если выключено, вместо точного времени будет показано: недавно, на этой неделе, в этом месяце или давно.']
      ];
      const root=mount(discovery?'Поиск и запросы':'Последняя активность',`<div class="fp-settings131-card fp-privacy155-card">
        ${fields.map(([id,field,title,hint])=>privacyToggle217(id,title,hint)).join('')}
      </div><div id="fpPrivacyStatus155" class="fp-privacy155-status" role="status">Загружаем настройки…</div>`,renderPrivacy);
      const deviceId=settingsDeviceId(),key='privacy:'+deviceId,account=localStorage.getItem('fpchat:account200');
      const inputs=fields.map(([id,field])=>[root.querySelector('#'+id),field]);
      const status=root.querySelector('#fpPrivacyStatus155');
      let statusTimer=0;
      const sameOwner=()=>settingsDeviceId()===deviceId&&localStorage.getItem('fpchat:account200')===account;
      const current=()=>root.isConnected&&sameOwner();
      const setBusy=value=>{for(const [input] of inputs)input.disabled=value;};
      const setStatus=(text,kind='')=>{clearTimeout(statusTimer);if(!current())return;status.textContent=text;status.className='fp-privacy155-status'+(kind?' '+kind:'');};
      const applyPrivacy=data=>{if(current())for(const [input,field] of inputs)input.checked=data[field]!==false;};
      async function saveToggle(input,field) {
        const wanted=input.checked,previous=!wanted;
        setBusy(true);setStatus('Сохраняем…');
        await queuePrivacy217(key, async()=>{
          if(!sameOwner())return;
          try {
            const response=await fetch('/api/profile/privacy',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,[field]:wanted})});
            const data=await response.json().catch(()=>null);
            if(!response.ok||!data?.ok)throw Error('privacy save failed');
            if(!current())return;
            applyPrivacy(data);setStatus('Сохранено','success');
            statusTimer=setTimeout(()=>{if(current()&&status.textContent==='Сохранено')setStatus('');},1200);
          }catch{if(current()){input.checked=previous;setStatus('Не удалось сохранить настройку.','error');}}
          finally{if(current())setBusy(false);}
        });
      }
      for(const [input,field] of inputs)input.onchange=()=>void saveToggle(input,field);
      void (async()=>{
        if(!deviceId){setStatus('Не удалось определить это устройство.','error');return;}
        try{
          await waitPrivacy217(key);
          if(!current())return;
          const response=await fetch('/api/profile/privacy?'+new URLSearchParams({deviceId}),{cache:'no-store'});
          const data=await response.json().catch(()=>null);
          if(!response.ok||!data?.ok)throw Error('privacy load failed');
          if(!current())return;
          applyPrivacy(data);setStatus('');setBusy(false);
        }catch{setStatus('Не удалось загрузить настройки конфиденциальности.','error');}
      })();
    }

    function renderPrivacyPhoto217() {
      currentPage='privacy-photo217';
      const account=localStorage.getItem('fpchat:account200'),signedIn=Boolean(account);
      const deviceId=settingsDeviceId(),photoKey='photo:'+account, sameAccount=()=>localStorage.getItem('fpchat:account200')===account&&settingsDeviceId()===deviceId;
      const photoScopeRow = (value, title, hint) => `
        <label class="fp-privacy155-option" for="fpPrivacyPhotoScope206-${value}">
          <span class="fp-privacy155-copy"><b>${safeText(title)}</b><small>${safeText(hint)}</small></span>
          <span class="fp-privacy155-switch"><input id="fpPrivacyPhotoScope206-${value}" type="radio" name="fpPrivacyPhotoScope206" value="${value}" disabled><span class="fp-privacy155-track"></span></span>
        </label>`;
      const root=mount('Фотография профиля',`<div class="fp-settings131-card fp-privacy155-card fp-photoscope206">
        <div class="fp-privacy155-option fp-photoscope206-head">
          <span class="fp-privacy155-copy"><b>Кому видна фотография</b><small>${signedIn ? 'Изменения сохраняются автоматически.' : 'Управление видимостью фотографии доступно после входа в аккаунт.'}</small></span>
        </div>
        ${photoScopeRow('all', 'Все', 'Фотография профиля видна всем пользователям.')}
        ${photoScopeRow('peers', 'Собеседники', 'Фотография профиля видна только собеседникам — пользователям с общим чатом.')}
        ${photoScopeRow('contacts', 'Мои контакты', 'Фотография видна пользователям, которых вы добавили в контакты.')}
        ${photoScopeRow('none', 'Никто', 'Фотография профиля скрыта от всех. Отображаются только инициалы.')}
      </div>
      <div id="fpPrivacyStatus155" class="fp-privacy155-status" role="status">${signedIn?'Загружаем настройки…':''}</div>`,renderPrivacy);
      const status=root.querySelector('#fpPrivacyStatus155');
      let statusTimer=0;
      const setStatus=(text,kind='')=>{
        clearTimeout(statusTimer);
        if(!root.isConnected||!sameAccount())return;
        status.textContent=text;status.className='fp-privacy155-status'+(kind?' '+kind:'');
      };
      const photoRadios = [...root.querySelectorAll('input[name="fpPrivacyPhotoScope206"]')];
      let confirmedPhotoScope = null;
      let photoSaveRevision=0;
      const setPhotoRadios = scope => { for (const radio of photoRadios) radio.checked = radio.value === scope; };
      const localPhoto = () => {
        try {
          const account = window.FPAccount200;
          if (account && typeof account.read === 'function') return String(account.read(account.AVATAR) || '');
        } catch {}
        try { return String(localStorage.getItem('fpchat:avatar200') || ''); } catch { return ''; }
      };
      const savePhotoScope = scope => {
        if (!signedIn || !photoRadios.length) return;
        const ticket=++photoSaveRevision;
        setStatus('Сохраняем…');
        // Последовательная очередь: быстрые переключения не теряются и не
        // противоречат друг другу; подтверждённое значение откатывается при ошибке.
        return queuePrivacy217(photoKey, async () => {
          if(!sameAccount())return;
          try {
            const publish = async card => {
              if(!sameAccount())throw Error('ACCOUNT_CHANGED');
              let photo = card.photo || '';
              if (scope === 'none') photo = '';
              else if (!photo && card.photoState !== 'deleted') photo = localPhoto();
              if(scope!=='none'&&!photo)throw Error('PHOTO_REQUIRED');
              return window.FPAccount200.api('card-settings', {
                save: true, revision: card.revision, bio: card.bio, bioScope: card.bioScope, photoScope: scope, photo
              });
            };
            const initial = (await window.FPAccount200.api('card-settings')).card;
            let result;
            try {
              result = await publish(initial);
            } catch (error) {
              if (error?.message !== 'CARD_CHANGED') throw error;
              // Конфликт revision: перечитать и повторить одну попытку.
              result = await publish((await window.FPAccount200.api('card-settings')).card);
            }
            if(!sameAccount())return;
            confirmedPhotoScope = result.card.photoScope;
            // Do not briefly restore a prior setting over the user's newer click.
            if(!root.isConnected||ticket!==photoSaveRevision)return;
            setPhotoRadios(confirmedPhotoScope);
            setStatus('Сохранено', 'success');
            statusTimer = setTimeout(() => {
              if (status.isConnected && status.textContent === 'Сохранено') setStatus('');
            }, 1200);
          } catch(error) {
            if(!root.isConnected||ticket!==photoSaveRevision)return;
            setPhotoRadios(confirmedPhotoScope);
            setStatus(error?.message==='PHOTO_REQUIRED'?'Сначала добавьте фотографию в профиле.':'Не удалось сохранить настройку.', 'error');
          }
        });
      };
      for (const radio of photoRadios) {
        radio.addEventListener('change', () => { if (radio.checked) void savePhotoScope(radio.value); });
      }
      if (signedIn) {
        waitPrivacy217(photoKey).then(()=>{if(!sameAccount()||!root.isConnected)return null;return window.FPAccount200.api('card-settings');}).then(result => {
          if (!root.isConnected||!sameAccount()||!result) return;
          const {card}=result;
          confirmedPhotoScope = ['all', 'peers', 'contacts', 'none'].includes(card.photoScope) ? card.photoScope : 'none';
          setPhotoRadios(confirmedPhotoScope);
          for (const radio of photoRadios) radio.disabled = false;
          setStatus('');
        }).catch(() => {
          if (root.isConnected) setStatus('Не удалось загрузить видимость фотографии.', 'error');
        });
      }

    }

    function renderBlacklist() {
      currentPage = 'blacklist';
      const root = mount('Чёрный список', '<div id="fpBlacklist162" class="fp-blacklist162"><div class="fp-blacklist162-loading">Загружаем список…</div></div>', renderPrivacy);
      const host = root.querySelector('#fpBlacklist162');
      const deviceId = settingsDeviceId();

      const renderEmpty = () => {
        host.replaceChildren();
        const empty = document.createElement('div');
        empty.className = 'fp-blacklist162-empty';
        const title = document.createElement('b');
        title.textContent = 'Чёрный список пуст';
        const text = document.createElement('span');
        text.textContent = 'Здесь появятся пользователи, которых вы заблокировали в запросах на новый чат.';
        empty.append(title, text);
        host.appendChild(empty);
      };

      const removeBlock = async (item, blockId, button) => {
        if (!blockId || button.disabled) return;
        button.disabled = true;
        button.textContent = 'Разблокируем…';
        try {
          const response = await fetch(`/api/chat-requests/blocks/${encodeURIComponent(blockId)}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deviceId })
          });
          const data = await response.json().catch(() => null);
          if (!response.ok || !data?.ok) throw new Error('unblock failed');
          item.remove();
          try { window.dispatchEvent(new CustomEvent('fpchat:block-list-changed')); } catch {}
          if (!host.querySelector('.fp-blacklist162-item')) renderEmpty();
        } catch {
          button.disabled = false;
          button.textContent = 'Разблокировать';
          const error = item.querySelector('.fp-blacklist162-error');
          if (error) error.textContent = 'Не удалось разблокировать пользователя.';
        }
      };

      const renderBlocks = (blocks) => {
        host.replaceChildren();
        if (!blocks.length) return renderEmpty();
        const list = document.createElement('div');
        list.className = 'fp-blacklist162-list';
        for (const block of blocks) {
          const user = block?.user || {};
          const item = document.createElement('div');
          item.className = 'fp-blacklist162-item';

          const avatar = document.createElement('div');
          avatar.className = 'fp-blacklist162-avatar';
          avatar.textContent = settingsInitials(user.displayName || user.username);

          const copy = document.createElement('div');
          copy.className = 'fp-blacklist162-copy';
          const name = document.createElement('b');
          name.textContent = user.displayName || user.username || 'Пользователь FPChat';
          const error = document.createElement('small');
          error.className = 'fp-blacklist162-error';
          copy.appendChild(name);
          if (user.username) {
            const handle = document.createElement('span');
            handle.textContent = `@${user.username}`;
            copy.appendChild(handle);
          }
          copy.appendChild(error);

          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'fp-blacklist162-unblock';
          button.textContent = 'Разблокировать';
          button.onclick = () => void removeBlock(item, block.blockId, button);

          item.append(avatar, copy, button);
          list.appendChild(item);
        }
        host.appendChild(list);
      };

      (async () => {
        if (!deviceId) {
          host.innerHTML = '<div class="fp-blacklist162-empty"><b>Не удалось определить устройство</b><span>Откройте настройки повторно.</span></div>';
          return;
        }
        try {
          const response = await fetch(`/api/chat-requests/blocks?${new URLSearchParams({ deviceId }).toString()}`, { cache: 'no-store' });
          const data = await response.json().catch(() => null);
          if (!response.ok || !data?.ok) throw new Error('blacklist load failed');
          renderBlocks(Array.isArray(data.blocks) ? data.blocks : []);
        } catch {
          host.innerHTML = '<div class="fp-blacklist162-empty"><b>Не удалось загрузить чёрный список</b><span>Проверьте соединение и откройте раздел снова.</span></div>';
        }
      })();
    }

    function renderMessages215() {
      currentPage='messages215';
      const root=mount('Сообщения',`<div class="fp-settings131-card fp-privacy155-card">
        <label class="fp-privacy155-option" for="fpAlwaysRead216"><span class="fp-privacy155-copy"><b>Показывать время прочтения</b><small>Всегда показывать время доставки или прочтения исходящих сообщений на этом устройстве.</small></span><span class="fp-privacy155-switch"><input id="fpAlwaysRead216" type="checkbox"><span class="fp-privacy155-track"></span></span></label>
        <div class="fp-privacy155-status" id="fpAlwaysReadStatus217" role="status"></div>
        <label class="fp-privacy155-option" for="fpHideRead216"><span class="fp-privacy155-copy"><b>Скрывать время прочтения</b><small>Собеседники будут видеть галочки, но не точное время, когда вы прочитали их сообщения.</small></span><span class="fp-privacy155-switch"><input id="fpHideRead216" type="checkbox" disabled><span class="fp-privacy155-track"></span></span></label>
        <div class="fp-privacy155-status" id="fpReadStatus216" role="status">Загружаем настройки…</div>
        <label class="fp-privacy155-option" for="fpBlockForward215"><span class="fp-privacy155-copy"><b>Запретить пересылку моих сообщений</b><small>Другие пользователи не смогут пересылать ваши сообщения. Ранее пересланные сообщения сохранятся.</small></span><span class="fp-privacy155-switch"><input id="fpBlockForward215" type="checkbox" disabled><span class="fp-privacy155-track"></span></span></label>
        <div class="fp-privacy155-status" id="fpForwardStatus215" role="status">Загружаем настройки…</div>
      </div>`,renderPrivacy);
      const display=root.querySelector('#fpAlwaysRead216'),displayStatus=root.querySelector('#fpAlwaysReadStatus217'),A=window.FPAppearance215;
      display.checked=A?.prefs().alwaysRead===true;display.disabled=!A;
      display.onchange=()=>{try{A.set({alwaysRead:display.checked});displayStatus.textContent='';}catch{display.checked=A.prefs().alwaysRead===true;displayStatus.textContent='Не удалось сохранить настройку.';}};
      const deviceId=settingsDeviceId();
      bindMessagePolicy(root,'#fpBlockForward215','#fpForwardStatus215','/api/profile/messages215','blockForwarding','forward-privacy215',deviceId);
      bindMessagePolicy(root,'#fpHideRead216','#fpReadStatus216','/api/profile/read-privacy216','hideReadTime','read-privacy216',deviceId);
    }
    // Both message privacy controls use the same confirmed-value/proof path.
    function bindMessagePolicy(root,inputSelector,statusSelector,endpoint,field,scope,deviceId){
      const input=root.querySelector(inputSelector),status=root.querySelector(statusSelector);
      let confirmed=false,challenge=null;
      const account=localStorage.getItem('fpchat:account200'),key='policy:'+endpoint+':'+deviceId;
      const sameOwner=()=>settingsDeviceId()===deviceId&&localStorage.getItem('fpchat:account200')===account;
      const current=()=>root.isConnected&&sameOwner();
      const load=async()=>{
        const res=await fetch(endpoint+'?'+new URLSearchParams({deviceId}),{cache:'no-store'});
        const data=await res.json();if(!res.ok||!data.ok||typeof data[field]!=='boolean')throw Error('privacy');
        if(!current())return false;
        confirmed=data[field];input.checked=confirmed;challenge=data.challenge215||null;
        if(!data.canChange215||challenge&&!window.FPAccount200?.savedCodes().has(challenge.room)){input.disabled=true;status.textContent='Подтвердите свой профиль: войдите в аккаунт или восстановите данные гостя.';return false;}
        return true;
      };
      async function request(save){
        if(!current())return;
        input.disabled=true;status.textContent=save?'Сохраняем…':'Загружаем настройки…';
        const wanted=input.checked;
        const perform=async()=>{
        try{
          if(!save){await waitPrivacy217(key);if(!current())return;if(await load()){input.disabled=false;status.textContent='';}return;}
          let proof215;
          if(challenge){
            const code=window.FPAccount200?.savedCodes().get(challenge.room);
            if(!code)throw Error('proof');
            const enc=new TextEncoder(),digest=await crypto.subtle.digest('SHA-256',enc.encode(code+':'+challenge.salt));
            const verifier=btoa(String.fromCharCode(...new Uint8Array(digest))),key=await crypto.subtle.importKey('raw',enc.encode(verifier),{name:'HMAC',hash:'SHA-256'},false,['sign']);
            const mac=await crypto.subtle.sign('HMAC',key,enc.encode(JSON.stringify(['FPChat/'+scope,deviceId,challenge.nonce,wanted])));
            proof215={nonce:challenge.nonce,mac:Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,'0')).join('')};
          }
          if(!sameOwner())return;
          const res=await fetch(endpoint,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,[field]:wanted,proof215})});
          const data=await res.json();if(!res.ok||!data.ok||typeof data[field]!=='boolean')throw Error('privacy');
          if(!current())return;
          confirmed=data[field];input.checked=confirmed;
          if(challenge&&!await load())return;
          input.disabled=false;status.textContent='Сохранено';
        }catch{if(!current())return;input.checked=confirmed;status.textContent=save?'Не удалось сохранить настройку.':'Не удалось загрузить настройку. Откройте раздел повторно.';input.disabled=!save||!!challenge;}
        };
        if(save)await queuePrivacy217(key,perform);else await perform();
      }
      input.onchange=()=>void request(true);void request(false);
    }

    function renderAppearance() {
      currentPage='appearance';
      const A=window.FPAppearance215;
      const choice=(id,label,theme=false)=>`<button type="button" class="fp-appearance215-choice" ${theme?'data-theme-choice215':'data-paper-choice215'}="${id}" aria-pressed="false"><span class="${theme?'fp-theme215-preview':'fp-wallpaper215-preview'}" ${theme?'data-mode':'data-paper'}="${id}">${theme?'<i></i><b></b><em></em>':''}</span><span>${label}</span></button>`;
      const root=mount('Оформление',`<div class="fp-appearance215">
        <section class="fp-appearance215-block"><h3>Тема</h3><div class="fp-appearance215-choices">${choice('auto','Системная',true)}${choice('light','Светлая',true)}${choice('dark','Тёмная',true)}</div></section>
        <section class="fp-appearance215-block">
          <label class="fp-appearance215-range" for="fpFont215"><b>Размер текста</b><output id="fpFontValue215"></output></label>
          <input id="fpFont215" type="range" min="12" max="24" step="1"><div class="fp-appearance215-slider-labels"><span>Меньше</span><span>Больше</span></div>
          <label class="fp-appearance215-range" for="fpRadius215"><b>Скругление</b><output id="fpRadiusValue215"></output></label>
          <input id="fpRadius215" type="range" min="2" max="30" step="1"><div class="fp-appearance215-slider-labels"><span>Квадратные</span><span>Круглые</span></div>
          <label class="fp-appearance215-range" for="fpTail215"><b>Уголки облачков</b><output id="fpTailValue215"></output></label>
          <input id="fpTail215" type="range" min="0" max="100" step="1"><div class="fp-appearance215-slider-labels"><span>Без уголков</span><span>Полные</span></div>
          <div class="fp-appearance215-sample"><div>Привет!</div><div>Как тебе оформление?</div></div>
          <button type="button" id="fpResetShape215" class="fp-appearance215-action">По умолчанию</button>
        </section>
        <section class="fp-appearance215-block"><h3>Обои чата</h3><div class="fp-appearance215-choices wallpapers">${choice('default','Стандартные')}${choice('gradient','Градиент')}${choice('geometry','Геометрия')}${choice('horizon','Горизонт')}${choice('custom','Свои')}</div>
          <input type="file" id="fpWallpaperFile215" accept="image/*" hidden><button type="button" id="fpUploadWallpaper215" class="fp-appearance215-action">Загрузить свои обои</button>
          <button type="button" id="fpDeleteWallpaper215" class="fp-appearance215-action danger">Удалить свои обои</button>
          <div class="fp-appearance215-status" role="status"></div>
        </section>
        <section class="fp-appearance215-block" id="fpQuickReactions230"><h3>Быстрые реакции</h3><div class="fp-appearance215-status" data-quick-count230 role="status"></div><div class="fp-quick-reactions230" data-quick-grid230></div><button type="button" class="fp-appearance215-action" data-quick-reset230>По умолчанию</button></section>
        <section class="fp-appearance215-block" id="fpMapTheme215"><h3>Тема карты</h3></section>
      </div>`,renderMain);
      const font=root.querySelector('#fpFont215'),radius=root.querySelector('#fpRadius215'),tail=root.querySelector('#fpTail215'),status=root.querySelector('[role=status]'),file=root.querySelector('#fpWallpaperFile215'),upload=root.querySelector('#fpUploadWallpaper215'),remove=root.querySelector('#fpDeleteWallpaper215');
      const sync=()=>{
        const p=A.prefs();font.value=p.font;radius.value=p.radius;tail.value=p.tail;root.querySelector('#fpFontValue215').textContent=p.font+' px';root.querySelector('#fpRadiusValue215').textContent=p.radius+' px';root.querySelector('#fpTailValue215').textContent=p.tail+'%';
        for(const b of root.querySelectorAll('[data-theme-choice215]'))b.setAttribute('aria-pressed',String(b.dataset.themeChoice215===A.theme()));
        for(const b of root.querySelectorAll('[data-paper-choice215]'))b.setAttribute('aria-pressed',String(b.dataset.paperChoice215===p.wallpaper));
        root.querySelector('[data-paper-choice215=custom]').hidden=remove.hidden=!A.hasCustom();
      };
      const change=fn=>{try{fn();status.textContent='';}catch{status.textContent='Не удалось сохранить оформление.';}sync();};
      for(const b of root.querySelectorAll('[data-theme-choice215]'))b.onclick=()=>change(()=>applyTheme(b.dataset.themeChoice215));
      for(const b of root.querySelectorAll('[data-paper-choice215]'))b.onclick=()=>change(()=>A.selectWallpaper(b.dataset.paperChoice215));
      font.oninput=()=>change(()=>A.set({font:Number(font.value)}));radius.oninput=()=>change(()=>A.set({radius:Number(radius.value)}));tail.oninput=()=>change(()=>A.set({tail:Number(tail.value)}));
      root.querySelector('#fpResetShape215').onclick=()=>change(()=>A.set({font:16,radius:18,tail:0}));
      upload.onclick=()=>file.click();remove.onclick=()=>change(()=>A.deleteWallpaper());
      file.onchange=async()=>{const image=file.files?.[0];file.value='';if(!image)return;upload.disabled=true;status.textContent='Подготавливаем обои…';try{await A.custom(image);status.textContent='';}catch(e){status.textContent=e.message||'Не удалось открыть изображение.';}finally{upload.disabled=false;if(root.isConnected)sync();}};
      const quick=root.querySelector('#fpQuickReactions230'),manager=window.FPReactionManager188;
      if(manager){
        void Promise.all([manager.loadCatalog(),manager.getQuickReactions()]).then(([catalog,selected])=>{
          if(!root.isConnected)return;
          let ids=selected.map(r=>r.id),busy=false;
          const grid=quick.querySelector('[data-quick-grid230]'),notice=quick.querySelector('[data-quick-count230]');
          const draw=()=>{
            notice.textContent=ids.length+' / '+catalog.quickLimit;
            for(const b of grid.children)b.setAttribute('aria-pressed',String(ids.includes(b.dataset.reactionId)));
          };
          const save=async next=>{
            if(busy)return;busy=true;
            try{ids=(await manager.setQuickReactions(next)).map(r=>r.id);draw();}
            catch{notice.textContent='Не удалось сохранить реакции.';}finally{busy=false;}
          };
          for(const reaction of catalog.reactions.filter(r=>r.enabled!==false)){
            const b=document.createElement('button');b.type='button';b.dataset.reactionId=reaction.id;b.textContent=reaction.value;b.setAttribute('aria-label','Реакция '+reaction.value);
            b.onclick=()=>{const has=ids.includes(reaction.id);if(has&&ids.length===1){notice.textContent='Оставьте хотя бы одну реакцию.';return;}if(!has&&ids.length>=catalog.quickLimit){notice.textContent='Сначала снимите одну из выбранных реакций.';return;}void save(has?ids.filter(id=>id!==reaction.id):[...ids,reaction.id]);};
            grid.append(b);
          }
          quick.querySelector('[data-quick-reset230]').onclick=()=>void save(null);draw();
        }).catch(()=>{quick.querySelector('[data-quick-count230]').textContent='Не удалось загрузить каталог.';});
      }else quick.hidden=true;
      const map=root.querySelector('#fpMapTheme215');if(window.FPLocation194?.themePicker)map.append(window.FPLocation194.themePicker());else map.hidden=true;
      sync();
    }

    function renderStorage() {
      currentPage = 'storage';
      if(window.FPStorage167?.open)return window.FPStorage167.open();
      mount('Данные и кэш','<div class="fp-settings131-card fp-settings131-dev"><div><b>Загрузка настроек…</b></div></div>',renderMain);
    }

    function renderAbout() {
      currentPage = 'about';
      baseRenderSettings();
      const panel = els.content.querySelector('.panel');
      const install = [...(panel?.querySelectorAll('.settings-section') || [])]
        .find((el) => el.querySelector('h3')?.textContent?.trim() === 'Установка приложения');
      install?.remove();
      panel?.querySelector('#settingsVersion')?.remove();

      const root = mount('О приложении', `<div class="fp-settings131-card"><div class="fp-settings131-about"><div class="fp-settings131-logo">FP</div><b>FPChat</b><span id="fpVersion131">Версия ${safeText(release.version)} · ${safeText(buildLabel)}</span></div><div id="fpInstallHost131"></div><a class="fp-settings131-link" href="https://github.com/Freep-o-0-rn/FPChat" target="_blank" rel="noopener noreferrer">${icons.github}<span>GitHub проекта</span></a></div>`, renderMain);
      if (install) {
        root.querySelector('#fpInstallHost131').appendChild(install);
        // Even a standalone window can be the old shortcut after transfer.
        if (window.FPDomainMigrationSetup195?.available() && window.FPPwa195) {
          const link = window.FPPwa195.installLink();
          link.className = 'btn btn-secondary';
          install.querySelector('#installHelpText').textContent = 'Откройте страницу установки в браузере с перенесённым профилем.';
          install.querySelector('#installPwaBtn').replaceWith(link);
        }
      }
      const loading186 = window.FPRuntime169?.loading;
      if (loading186) {
        const diagnostics = document.createElement('div');
        diagnostics.className = 'fp-settings131-card';
        diagnostics.innerHTML = '<b>Диагностика загрузки</b><p>Сохраняет время загрузки и типы ошибок текущего запуска. Без содержимого переписки и медиа. Отчёт никуда не отправляется автоматически.</p><button id="fpLoadingExport186" class="btn btn-secondary" type="button">Скачать отчёт загрузки</button><button id="fpLoadingReset186" class="btn btn-secondary" type="button">Очистить замеры</button><p id="fpLoadingStatus186" role="status"></p>';
        root.querySelector('.fp-settings131-body').appendChild(diagnostics);
        diagnostics.querySelector('#fpLoadingExport186').onclick = () => {
          try { loading186.download(); diagnostics.querySelector('#fpLoadingStatus186').textContent = 'Отчёт подготовлен для сохранения.'; }
          catch { diagnostics.querySelector('#fpLoadingStatus186').textContent = 'Не удалось сохранить отчёт. Попробуйте ещё раз.'; }
        };
        diagnostics.querySelector('#fpLoadingReset186').onclick = () => {
          loading186.reset(); diagnostics.querySelector('#fpLoadingStatus186').textContent = 'Замеры чатов и медиа очищены. Время запуска сохранено.';
        };
      }
    }

    function openPage(page) {
      if (page === 'security204'&&window.FPAccount200?.read(window.FPAccount200.MARK))return renderAccount209('security','settings',renderMain);
      if (page === 'devices200') return renderDevices();
      if (page === 'profile') return renderProfile();
      if (page === 'notifications') return renderNotifications();
      if (page === 'privacy') return renderPrivacy();
      if (page === 'privacy-discovery217'||page === 'privacy-presence217') return renderPrivacyToggles217(page);
      if (page === 'privacy-photo217') return renderPrivacyPhoto217();
      if (page === 'blacklist') return renderBlacklist();
      if (page === 'messages215') return renderMessages215();
      if (page === 'appearance') return renderAppearance();
      if (page === 'stickers221') return window.FPExpressions221?.openManager();
      if (page === 'storage') return renderStorage();
      if (page === 'about') return renderAbout();
      renderMain();
    }

    function blockNativeLongPress(root) {
      root.addEventListener('contextmenu', (e) => {
        if (e.target.closest('input,textarea,select,[contenteditable="true"]')) return;
        e.preventDefault();
        e.stopPropagation();
      }, true);
      root.addEventListener('dragstart', (e) => {
        if (!e.target.closest('input,textarea,[contenteditable="true"]')) e.preventDefault();
      }, true);
    }

    function installBackSwipe(root, goBack) {
      if (typeof PointerEvent === 'undefined') return () => {};
      const EDGE_PX = 32;
      let gesture = null;
      let suppressClickUntil = 0;
      const editable = (t) => Boolean(t.closest('input,textarea,select,[contenteditable="true"]'));

      const down = (e) => {
        if (e.pointerType === 'mouse' || e.button !== 0 || editable(e.target) || e.clientX > EDGE_PX) return;
        gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), mode: null, dx: 0 };
        try { root.setPointerCapture(e.pointerId); } catch {}
      };
      const move = (e) => {
        if (!gesture || gesture.id !== e.pointerId) return;
        const dx = e.clientX - gesture.x;
        const dy = e.clientY - gesture.y;
        if (!gesture.mode && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
          gesture.mode = dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.15 ? 'back' : 'other';
        }
        if (gesture.mode !== 'back') return;
        e.preventDefault();
        e.stopPropagation();
        gesture.dx = Math.max(0, dx);
        const w = Math.max(1, root.clientWidth);
        const x = Math.min(gesture.dx, w * .88);
        root.style.transform = `translate3d(${x}px,0,0)`;
        root.style.opacity = String(Math.max(.72, 1 - x / w * .22));
      };
      const finish = (e, cancelled) => {
        if (!gesture || gesture.id !== e.pointerId) return;
        const velocity = gesture.dx / Math.max(1, performance.now() - gesture.t);
        const commit = !cancelled && gesture.mode === 'back' && (gesture.dx >= 82 || (gesture.dx >= 46 && velocity >= .55));
        try { root.releasePointerCapture(e.pointerId); } catch {}
        gesture = null;
        root.classList.add('fp-settings131-anim');
        if (!commit) {
          root.style.transform = '';
          root.style.opacity = '';
          setTimeout(() => root.classList.remove('fp-settings131-anim'), 180);
          return;
        }
        suppressClickUntil = Date.now() + 450;
        root.style.transform = 'translate3d(105%,0,0)';
        root.style.opacity = '.7';
        setTimeout(goBack, 135);
      };
      const up = (e) => finish(e, false);
      const cancel = (e) => finish(e, true);
      const click = (e) => {
        if (Date.now() < suppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
      };

      root.addEventListener('pointerdown', down, { passive: true });
      root.addEventListener('pointermove', move, { passive: false });
      root.addEventListener('pointerup', up, { passive: true });
      root.addEventListener('pointercancel', cancel, { passive: true });
      root.addEventListener('click', click, true);
      return () => {
        root.removeEventListener('pointerdown', down);
        root.removeEventListener('pointermove', move);
        root.removeEventListener('pointerup', up);
        root.removeEventListener('pointercancel', cancel);
        root.removeEventListener('click', click, true);
      };
    }

    window.FPDevices218={open:id=>{setView('settings');void renderDevices(id||null);}};
    renderSettings = function renderSettings131() { renderMain(); };
    window.FPSettings131=Object.freeze({restore:page=>{if(state.view==='settings'&&!state.roomId){if(page&&page!=='main')openPage(page);else renderMain();}}});
    const restored=window.takeSettingsReload230?.();if(restored)window.FPSettings131.restore(restored);

    // Account pages use an exclusive profile lock and run in a separate document.
    // Reopen only the requested settings screen after the chat shell is ready.
    const target = new URLSearchParams(location.search).get('settings');
    if (location.pathname === '/' && (['main','profile','devices200','security204'].includes(target))) {
      const restore = () => {
        const url = new URL(location.href);
        url.searchParams.delete('settings');
        history.replaceState(history.state, '', url.pathname + url.search + url.hash);
        if (state.roomId) return;
        setView('settings');
        if (target !== 'main') openPage(target);
      };
      if (window.__fpBootReady169At) restore();
      else window.addEventListener('fpchat:boot-ready', restore, {once:true});
    }
  };

  boot();
})();
