'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
process.env.FPCHAT_GROUPS230_DEV='1';
run(async({newClient,origin,errors,temp})=>{
  async function registered(name,username){
    const p=await newClient(x=>x.setViewportSize({width:390,height:844}));
    await p.goto(origin+'/account?mode=register');await wizard.fill(p,name,username,'demo456','Какая была первая игра?','тестовая фраза');
    await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});
    await p.waitForFunction(()=>window.FPGroups230?.enabled()&&!document.getElementById('bootHold152'));
    return p;
  }
  const a=await registered('Owner230','owner230'),b=await registered('Member230','member230');
  const call=(p,route,body={})=>p.evaluate(({route,body})=>FPGroupCrypto230.call(route,body),{route,body});
  const crypto=(p,expr,arg)=>p.evaluate(expr,arg);
  await a.getByRole('button',{name:'Новый чат',exact:true}).click();
  await a.getByRole('button',{name:'Групповой чат',exact:true}).click();
  await a.getByLabel('Поиск по @username').fill('member230');
  await a.getByRole('button',{name:'Найти',exact:true}).click();
  await a.locator('.fp-g230-choice-list').getByText('Member230',{exact:true}).click();
  await a.getByRole('button',{name:'Далее',exact:true}).click();
  await a.getByLabel('Название',{exact:true}).fill('Группа 230');
  await a.getByLabel('Тип группы').selectOption('open');
  await a.locator('.fp-g230-create-flow').getByRole('button',{name:'Создать',exact:true}).click();
  await a.locator('.fp-g230-identity').getByText('Группа 230',{exact:true}).waitFor({timeout:30000});
  await a.locator('.fp-g230-composer button[aria-label="Отправить"]').waitFor();
  const id=await a.evaluate(()=>FPGroups230.activeId());
  assert((await call(b,'invitations')).invitations.some(x=>x.groupId===id));
  await a.locator('.fp-g230-identity').click();
  await a.getByRole('tab',{name:'Участники'}).waitFor();
  assert.equal(await a.getByRole('button',{name:'Роли и разрешения'}).count(),0);
  await a.getByRole('tab',{name:'Медиа'}).click();
  await a.getByText('Пока ничего нет',{exact:true}).waitFor();
  await a.locator('.fp-g230-profile-modal').getByRole('button',{name:'Назад'}).click();
  const send=async(p,value)=>{await p.locator('.fp-g230-composer textarea').fill(value);await p.getByRole('button',{name:'Отправить',exact:true}).click();await p.locator('.fp-g230-feed').getByText(value,{exact:true}).waitFor({timeout:20000});};
  const open=async(p)=>{await p.evaluate(id=>FPGroups230.open(id),id);await p.locator('.fp-g230-identity').getByText('Группа 230',{exact:true}).waitFor();};
  await send(a,'secret-before-join-230');
  // The ordinary search field keeps the local filter; explicit catalog search
  // puts public group matches into the same list without opening a directory.
  await b.locator('#chatSearch').fill('Группа 230');
  await b.getByRole('button',{name:'Найти группы по названию',exact:true}).click();
  await b.locator('#fp-g230-global-results').getByText('Группа 230',{exact:true}).click();
  await b.getByRole('button',{name:'Вступить',exact:true}).click();
  await b.locator('.fp-g230-identity').getByText('Группа 230',{exact:true}).waitFor({timeout:30000});
  assert.equal(await b.getByText('secret-before-join-230',{exact:true}).count(),0);
  const info=(await call(b,'info',{id})).group;assert.equal(info.me.historyFloor,info.membershipRevision);
  // Exercise the actual role screens on mobile, then assert the server state.
  await a.getByRole('button',{name:'Меню группы',exact:true}).click();
  await a.getByRole('button',{name:'Роли и разрешения',exact:true}).click();
  await a.getByLabel('Стиль').selectOption('undead');
  await a.getByRole('button',{name:'Применить шаблон',exact:true}).click();
  await a.getByText('Король-лич',{exact:true}).waitFor();
  await a.getByRole('button',{name:'Создать роль',exact:true}).click();
  await a.getByLabel('Название роли').fill('Хранитель');
  for(const label of ['Сообщения','Фото и видео','Файлы','Ставить реакции','Пересылать сообщения']){
    await a.getByLabel(label,{exact:true}).check();
  }
  await a.getByRole('button',{name:'Сохранить',exact:true}).click();
  await a.getByText('Хранитель',{exact:true}).waitFor();
  const custom=(await call(a,'roles/list',{id})).roles.find(r=>r.name==='Хранитель');
  assert(custom?.rights.includes('photo_video'));
  const grip=a.getByRole('button',{name:'Перетащить Хранитель',exact:true});
  const target=a.getByRole('button',{name:'Перетащить Некромант',exact:true});
  await grip.scrollIntoViewIfNeeded();await target.scrollIntoViewIfNeeded();
  const from=await grip.boundingBox(),to=await target.boundingBox();
  await a.mouse.move(from.x+from.width/2,from.y+from.height/2);await a.mouse.down();
  await a.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:8});await a.mouse.up();
  await a.getByRole('button',{name:'Сохранить порядок',exact:true}).click();
  await a.waitForFunction(()=>{const lines=[...document.querySelectorAll('.fp-g230-role-line strong')].map(x=>x.textContent);return lines.indexOf('Некромант')<lines.indexOf('Хранитель')&&lines.includes('Хранитель');});
  await a.waitForFunction(()=>[...document.querySelectorAll('.fp-g230-sheet button')].some(x=>x.textContent==='Сохранить порядок'&&x.disabled));
  const reordered=(await call(a,'roles/list',{id})).roles;
  assert(reordered.find(r=>r.id==='admin').rank>reordered.find(r=>r.id===custom.id).rank);
  await a.getByRole('button',{name:'Назад',exact:true}).last().click(); // close roles sheet
  await a.getByRole('button',{name:'Меню группы',exact:true}).click();
  await a.getByRole('button',{name:'Участники',exact:true}).click();
  await a.getByText('Member230',{exact:true}).click();
  await a.getByLabel('Роль').selectOption(custom.id);
  await a.getByRole('button',{name:'Назначить роль',exact:true}).click();
  await a.locator('.fp-g230-row').filter({has:a.getByText('Member230',{exact:true})}).getByText('@member230 · Хранитель',{exact:true}).waitFor();
  await a.getByRole('button',{name:'Назад',exact:true}).last().click();
  assert.equal((await call(b,'info',{id})).group.me.roleId,custom.id);
  console.log('PASS 230 mobile role editor, preset and custom assignment; global group search');
  const aInfo=(await call(a,'info',{id})).group;
  assert.equal(aInfo.membershipRevision,info.membershipRevision);
  await assert.rejects(call(b,'crypto/keys',{id,epochs:[1]}),/GROUP_HISTORY_FORBIDDEN/);
  // Explicit refresh in test for deterministic timing, WebSocket invalidations
  // also refresh the receiving group in normal use.
  await a.getByRole('button',{name:'Обновить',exact:true}).click();
  await a.waitForFunction(()=>!document.querySelector('.fp-g230-composer button[aria-label="Отправить"]').disabled);
  await send(a,'secret-after-join-230');
  await b.locator('.fp-g230-feed').getByText('secret-after-join-230',{exact:true}).waitFor({timeout:20000});
  await send(b,'reply-from-member-230');
  await a.locator('.fp-g230-feed').getByText('reply-from-member-230',{exact:true}).waitFor({timeout:20000});
  await send(b,'consecutive-member-230');
  const grouped=a.locator('.fp-g230-message').filter({has:a.getByText('consecutive-member-230',{exact:true})});
  await grouped.waitFor({timeout:20000});await a.waitForFunction(()=>[...document.querySelectorAll('.fp-g230-message.continuation')].some(n=>n.textContent.includes('consecutive-member-230')));
  await a.locator('.fp-g230-identity small').filter({hasText:'онлайн'}).waitFor();
  const author=a.getByRole('button',{name:'Профиль Member230',exact:true}).first();await author.click();
  await a.getByRole('dialog',{name:'Профиль @member230',exact:true}).waitFor();
  await a.getByRole('dialog',{name:'Профиль @member230',exact:true}).getByRole('button',{name:'Закрыть',exact:true}).click();
  await b.locator('.fp-g230-message').filter({has:b.getByText('secret-after-join-230',{exact:true})}).click({button:'right'});
  await b.getByRole('button',{name:'🔥',exact:true}).click();
  await a.locator('.fp-g230-reaction [data-reaction-member230][title="Member230"]:not([hidden])').waitFor({timeout:20000});
  console.log('PASS 230 same-author grouping, online count, shared profile and reaction avatars');
  const DB=require('better-sqlite3'),db=new DB(path.join(temp,'test.sqlite'),{readonly:true});
  try{
    const rows=db.prepare('SELECT sealed FROM group_messages230').all();
    assert(rows.length>=4);assert(rows.every(x=>!x.sealed.includes('secret')&&!x.sealed.includes('reply-from')));
    assert.equal(db.prepare('SELECT count(*) n FROM group_epochs230 WHERE group_id=?').get(id).n,2);
  }finally{db.close();}
  console.log('PASS 230 actual browser group creation, open admission, hidden history, rotating envelope keys, encrypted bidirectional messages');
  // Attach a real image, verify encrypted data reaches disk and recipient loads it.
  const png=await a.evaluate(()=>{const c=document.createElement('canvas');c.width=24;c.height=24;c.getContext('2d').fillRect(0,0,24,24);return c.toDataURL('image/png').split(',')[1];});
  await a.locator('.fp-g230-composer input[type="file"]').setInputFiles({name:'test230.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await a.getByRole('button',{name:'Отправить',exact:true}).click();
  await b.locator('.fp-g230-media img').waitFor({timeout:30000});
  await b.locator('.fp-g230-media img').click();
  const viewer=b.locator('#mediaViewerRoot .fp-gallery134');
  await viewer.locator('[data-slot=current] img').waitFor({timeout:30000});
  assert.equal(await b.evaluate(()=>FPMediaManager177.currentViewer().fpGroup230),true);
  await viewer.getByRole('button',{name:'Закрыть',exact:true}).click();
  assert.equal(await b.locator('.fp-g230-feed').count(),1);
  await b.locator('.fp-g230-identity').click();
  await b.getByRole('tab',{name:'Медиа'}).click();
  await b.getByRole('button',{name:'test230.png'}).click();
  await viewer.locator('[data-slot=current] img').waitFor({timeout:30000});
  await viewer.getByRole('button',{name:'Закрыть',exact:true}).click();
  assert.equal(await b.locator('.fp-g230-profile-modal').count(),1);
  await b.locator('.fp-g230-profile-modal').getByRole('button',{name:'Назад'}).click();
  const disk=fs.readdirSync(path.join(temp,'uploads','groups230'));
  assert(disk.length>0);assert.notEqual(fs.readFileSync(path.join(temp,'uploads','groups230',disk[0]),'utf8'),Buffer.from(png,'base64').toString('utf8'));
  console.log('PASS 230 protected image attachment upload, decrypt and display');
  const member=(await call(a,'members',{id})).members.find(m=>m.name==='Member230');assert(member);
  await call(a,'remove',{id,memberId:member.id});
  await assert.rejects(call(b,'thread/sync',{id}),/GROUP_MEMBER_REQUIRED/);
  await assert.rejects(call(b,'attachment/get',{id,attachmentId:'13db76d2-2edd-43ac-8e00-6aa8abce6461'}),/GROUP_MEMBER_REQUIRED/);
  await b.waitForFunction(()=>!FPGroups230.activeId(),{},{timeout:20000});
  await a.getByRole('button',{name:'Обновить',exact:true}).click();
  await a.waitForFunction(()=>!document.querySelector('.fp-g230-composer button[aria-label="Отправить"]').disabled);
  await send(a,'after-removal-230');
  console.log('PASS 230 revocation removes group screen, rejects history and media, new epoch sends');
  // The registered identity is sealed by the existing account key rather than
  // a per-browser key: a second device should decrypt prior authorised history.
  const a2=await newClient(x=>x.setViewportSize({width:1000,height:850}));
  await a2.goto(origin+'/account?mode=login');
  await a2.fill('#login','owner230');await a2.fill('#password','demo456');await a2.getByRole('button',{name:'Войти',exact:true}).click();
  await a2.locator('#answer').fill('тестовая фраза');await a2.getByRole('button',{name:'Открыть чаты',exact:true}).click();
  await a2.waitForURL(origin+'/',{timeout:30000});
  await a2.waitForFunction(()=>window.FPGroups230?.enabled()&&!document.getElementById('bootHold152'));
  await open(a2);
  assert.equal(await a2.locator('#contentPane > .fp-g230-embedded').count(),1);
  assert(await a2.locator('#chatRows').isVisible());
  assert.equal(await a2.evaluate(()=>document.querySelector('#appRoot').inert),false);
  console.log('PASS 230 desktop group opens in shared content pane with chat list available');
  await a2.locator('.fp-g230-feed').getByText('after-removal-230',{exact:true}).waitFor({timeout:20000});
  await a2.locator('.fp-g230-feed').getByText('secret-before-join-230',{exact:true}).waitFor({timeout:20000});
  console.log('PASS 230 existing account login on a second browser decrypts old and current epochs');
  const input=a2.locator('.fp-g230-composer textarea');
  await input.fill('encrypted-draft-230');
  await a2.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('fpchat:group-draft230:')&&localStorage.getItem(k)&&!localStorage.getItem(k).includes('encrypted-draft-230')));
  await a2.reload();await a2.waitForFunction(()=>window.FPGroups230?.enabled()&&!document.getElementById('bootHold152'));
  await a2.getByText('Черновик: encrypted-draft-230',{exact:true}).waitFor({timeout:15000});
  await open(a2);await a2.waitForFunction(()=>document.querySelector('.fp-g230-composer textarea')?.value==='encrypted-draft-230');
  console.log('PASS 230 encrypted group draft restored in list and composer after reload');
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
