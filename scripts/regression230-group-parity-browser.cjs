'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
process.env.FPCHAT_GROUPS230_DEV='1';
run(async({newClient,origin,errors})=>{
  async function registered(name,user){
    const p=await newClient(x=>x.setViewportSize({width:390,height:844}));
    await p.goto(origin+'/account?mode=register');
    await wizard.fill(p,name,user,'demo456','Какая была первая игра?','тестовая фраза');
    await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});
    await p.waitForFunction(()=>window.FPGroups230?.enabled()&&!document.getElementById('bootHold152'));
    await p.evaluate(()=>FPGroupCrypto230.identity());
    return p;
  }
  const a=await registered('ParityOwner','parityowner230'),b=await registered('ParityMember','paritymember230');
  const call=(p,route,body)=>p.evaluate(({route,body})=>FPGroupCrypto230.call(route,body),{route,body});
  const group=(await call(a,'create',{title:'Parity group',type:'open',history:'visible'})).group,id=group.id;
  await call(b,'join',{id});
  const ready=p=>p.waitForFunction(()=>document.querySelector('#groupSendForm230')?.dataset.groupReady230==='1'&&FPScroll173.phase==='ready');
  await a.evaluate(id=>FPGroups230.open(id),id);await ready(a);
  await b.evaluate(id=>FPGroups230.open(id),id);await ready(b);
  const rows=p=>p.locator('.fp-g230-message:not([data-deleted230])');
  const message=(p,text)=>rows(p).filter({hasText:text});
  async function send(p,text){
    await p.fill('#groupMsgInput230',text);await p.click('#groupSendBtn230');
    await message(p,text.split('\n')[0]).last().waitFor();
    await p.waitForFunction(()=>document.querySelector('#groupMsgInput230').value==='');
  }
  for(let i=0;i<14;i++)await send(a,'Parity row '+String(i).padStart(2,'0')+'\nSecond line\nThird line');
  await send(b,'Other member parity marker');await message(a,'Other member parity marker').waitFor();
  assert.equal(await a.locator('.fp-g230-feed > .date-sep').count(),1);
  const feed=a.locator('.fp-g230-feed'),originTime=await a.evaluate(()=>performance.timeOrigin);
  await feed.hover();await a.mouse.wheel(0,-600);
  await a.waitForFunction(()=>FPScroll173.positionState.debug()?.mode==='READ_HISTORY');
  await a.waitForTimeout(450);
  const anchor=p=>p.evaluate(()=>FPScroll173.positionState.debug().anchors[0]);
  const before=await anchor(a);assert(before?.id>0);
  await a.locator('.fp-g230-shell .new-messages-pill').waitFor();
  await a.locator('#groupBack230').click();await a.waitForFunction(()=>!FPGroups230.activeId());
  assert.equal(await a.evaluate(()=>performance.timeOrigin),originTime);
  await a.evaluate(id=>FPGroups230.open(id),id);await ready(a);
  let after=await anchor(a);assert.equal(after.id,before.id);assert(Math.abs(after.offset-before.offset)<5);
  await a.reload();await ready(a);
  assert.equal(await a.evaluate(()=>FPGroups230.activeId()),id);
  after=await anchor(a);assert.equal(after.id,before.id);assert(Math.abs(after.offset-before.offset)<5);
  // Return to bottom via the same scroll owner; do not jump when hidden messages
  // are sent while the user is reading earlier history.
  await a.locator('.fp-g230-shell .new-messages-pill').click();
  await a.waitForFunction(()=>FPScroll173.positionState.debug()?.mode==='FOLLOW_BOTTOM');
  await message(a,'Other member parity marker').locator('.bubble').click({button:'right'});
  await a.getByRole('button',{name:'Ответить',exact:true}).click();
  await a.fill('#groupMsgInput230','Parity reply draft');
  await a.waitForFunction(async id=>{const key=Object.keys(localStorage).find(k=>k.startsWith('fpchat:group-draft230:')&&k.endsWith(':'+id));if(!key)return false;const packed=localStorage.getItem(key);if(!packed||packed.includes('Parity reply draft'))return false;try{const draft=await FPGroupCrypto230.openDraft(id,packed);return draft?.text==='Parity reply draft'&&draft.replyId>0;}catch{return false;}},id);
  await a.reload();await ready(a);
  await a.waitForFunction(()=>document.querySelector('#groupMsgInput230')?.value==='Parity reply draft'&&!document.querySelector('.fp-g230-shell .reply-composer-bar').hidden);
  assert((await a.locator('.fp-g230-shell .reply-composer-bar').innerText()).includes('Other member parity marker'));
  await a.click('#groupSendBtn230');
  await message(a,'Parity reply draft').locator('.reply-block-preview').filter({hasText:'Other member parity marker'}).waitFor();
  console.log('PASS 230.0.12 group date, shared scroll, Back/F5 checkpoint, encrypted reply draft and quote preview');

  const ownId=Number(await message(b,'Parity reply draft').getAttribute('data-message230'));
  await b.evaluate(mid=>FPMessageSelection230.start(mid,false),ownId);
  assert(await b.getByRole('button',{name:'Удалить выбранные сообщения'}).isDisabled());
  await b.locator('.message-selection-close').click();
  const first=message(a,'Parity reply draft'),second=message(a,'Other member parity marker').filter({hasNotText:'Parity reply draft'});
  const firstId=Number(await first.getAttribute('data-message230')),secondId=Number(await second.getAttribute('data-message230'));
  await a.evaluate(mid=>FPMessageSelection230.start(mid,true),firstId);
  await second.click();
  await a.getByRole('button',{name:'Удалить выбранные сообщения'}).click();
  assert.equal(await a.getByRole('button',{name:'Удалить у меня',exact:true}).count(),0);
  await a.getByRole('button',{name:'Удалить у всех',exact:true}).click();
  await a.waitForFunction(ids=>ids.every(mid=>document.querySelector('.fp-g230-message[data-message230="'+mid+'"][data-deleted230]')),[firstId,secondId]);
  await a.locator('.fp-g230-identity').click();
  await a.getByRole('button',{name:'Поиск',exact:true}).click();
  await a.getByRole('searchbox',{name:'Поиск по сообщениям',exact:true}).fill('Parity row 00');
  await a.locator('.fp-history-search174-results').getByText(/Parity row 00/).waitFor();
  assert(await a.evaluate(()=>FPRuntime169.loading.report().records.some(r=>r.kind==='group-history'&&r.status==='ok')));
  console.log('PASS 230.0.12 common group selection, forbidden member deletion, moderator bulk delete and search; 231 history diagnostics');
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
