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
  await a.getByRole('button',{name:'Группы',exact:true}).click();
  await a.getByRole('button',{name:'Создать группу',exact:true}).click();
  await a.getByLabel('Название',{exact:true}).fill('Группа 230');
  await a.getByLabel('Тип группы').selectOption('open');
  await a.locator('.fp-g230-sheet').getByRole('button',{name:'Создать',exact:true}).click();
  await a.locator('.fp-g230-identity').getByText('Группа 230',{exact:true}).waitFor({timeout:30000});
  await a.locator('.fp-g230-composer button[aria-label="Отправить"]').waitFor();
  const id=await a.evaluate(()=>FPGroups230.activeId());
  const send=async(p,value)=>{await p.locator('.fp-g230-composer textarea').fill(value);await p.getByRole('button',{name:'Отправить',exact:true}).click();await p.locator('.fp-g230-feed').getByText(value,{exact:true}).waitFor({timeout:20000});};
  const open=async(p)=>{await p.evaluate(id=>FPGroups230.open(id),id);await p.locator('.fp-g230-identity').getByText('Группа 230',{exact:true}).waitFor();};
  await send(a,'secret-before-join-230');
  // New member joins via real directory UI.
  await b.getByRole('button',{name:'Группы',exact:true}).click();
  await b.getByLabel('Поиск по названию').fill('Группа 230');
  await b.locator('.fp-g230-directory-results').getByText('Группа 230',{exact:true}).click();
  await b.getByRole('button',{name:'Вступить',exact:true}).click();
  await b.locator('.fp-g230-identity').getByText('Группа 230',{exact:true}).waitFor({timeout:30000});
  assert.equal(await b.getByText('secret-before-join-230',{exact:true}).count(),0);
  const info=(await call(b,'info',{id})).group;assert.equal(info.me.historyFloor,info.membershipRevision);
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
  const DB=require('better-sqlite3'),db=new DB(path.join(temp,'test.sqlite'),{readonly:true});
  try{
    const rows=db.prepare('SELECT sealed FROM group_messages230').all();
    assert(rows.length>=3);assert(rows.every(x=>!x.sealed.includes('secret')&&!x.sealed.includes('reply-from')));
    assert.equal(db.prepare('SELECT count(*) n FROM group_epochs230 WHERE group_id=?').get(id).n,2);
  }finally{db.close();}
  console.log('PASS 230 actual browser group creation, open admission, hidden history, rotating envelope keys, encrypted bidirectional messages');
  // Attach a real image, verify encrypted data reaches disk and recipient loads it.
  const png=await a.evaluate(()=>{const c=document.createElement('canvas');c.width=24;c.height=24;c.getContext('2d').fillRect(0,0,24,24);return c.toDataURL('image/png').split(',')[1];});
  await a.locator('.fp-g230-composer input[type="file"]').setInputFiles({name:'test230.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await a.getByRole('button',{name:'Отправить',exact:true}).click();
  await b.locator('.fp-g230-media img').waitFor({timeout:30000});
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
