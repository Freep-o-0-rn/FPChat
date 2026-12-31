'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
process.env.FPCHAT_GROUPS230_DEV='1';
run(async({newClient,origin,errors})=>{
  async function registered(name,username){
    const p=await newClient(x=>x.setViewportSize({width:390,height:844}));
    await p.goto(origin+'/account?mode=register');
    await wizard.fill(p,name,username,'demo456','Какая была первая игра?','тестовая фраза');
    await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});
    await p.waitForFunction(()=>window.FPAccount200&&window.FPSystem144&&!document.getElementById('bootHold152'));
    return p;
  }
  const a=await registered('Owner230','owner230'),b=await registered('Member230','member230');
  const api=(p,route,body={})=>p.evaluate(({route,body})=>FPAccount200.api(route,body),{route,body});
  const call=(p,route,body={})=>api(p,'groups230/'+route,body);
  async function open(p){
    const root=p.locator('.fp-system145-overlay');
    if(await root.count())await root.getByRole('button',{name:'Назад',exact:true}).click();
    await p.evaluate(()=>FPSystem144.refresh());await p.locator('.fp-system145-row').click();
    return root;
  }
  assert.equal((await call(a,'capabilities')).enabled,true);
  const {contacts}=await api(a,'contacts201',{action:'add',username:'member230'});
  const contact=contacts.find(x=>x.username==='member230');assert(contact);
  const group=(await call(a,'create',{title:'Private invite 230',type:'private'})).group;
  const reject=(await call(a,'create',{title:'Reject invite 230',type:'private'})).group;
  await call(a,'invite',{id:group.id,contactId:contact.id});
  await call(a,'invite',{id:reject.id,contactId:contact.id});
  let root=await open(b);
  const card=(name)=>root.locator('.fp-system145-event').filter({hasText:name});
  await card('Private invite 230').getByRole('button',{name:'Принять',exact:true}).click();
  await card('Private invite 230').getByText('Принято',{exact:true}).waitFor();
  await card('Reject invite 230').getByRole('button',{name:'Отклонить',exact:true}).click();
  await card('Reject invite 230').getByText('Отклонено',{exact:true}).waitFor();
  assert.deepEqual((await call(b,'list')).groups.map(g=>g.id),[group.id]);
  root=await open(b);
  await card('Private invite 230').getByText('Принято',{exact:true}).waitFor();
  assert.equal(await card('Private invite 230').getByRole('button',{name:'Принять'}).count(),0);
  console.log('PASS 230 system chat invitation accept/reject and persistence after reopening');
  const closed=(await call(a,'create',{title:'Closed application 230',type:'closed'})).group;
  await call(b,'request',{id:closed.id});
  root=await open(a);
  await card('Closed application 230').getByRole('button',{name:'Принять',exact:true}).click();
  await card('Closed application 230').getByText('Принято',{exact:true}).waitFor();
  assert((await call(b,'list')).groups.some(g=>g.id===closed.id));
  console.log('PASS 230 system chat admission approval on real browser and server');
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
