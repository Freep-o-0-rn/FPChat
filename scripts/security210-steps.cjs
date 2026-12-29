'use strict';
const assert=require('node:assert/strict');
const click=(p,name)=>p.getByRole('button',{name,exact:true}).first().click();
const toggle=(p,name='Защита PIN-кодом')=>p.getByRole('switch',{name,exact:true});
async function enterPin(p,pin){
  await p.locator('#pin204').waitFor();
  assert.equal(await p.locator('#content input,#content textarea,#content [contenteditable=true]').count(),0,'PIN must not summon native keyboard/autofill');
  for(const digit of pin)await p.locator('[data-pin-digit="'+digit+'"]').click();
}
async function finishSetup(p,password,pin){
  await p.fill('#password',password);await click(p,'Продолжить');
  await enterPin(p,pin);
  await p.getByText('Повторите PIN-код',{exact:true}).first().waitFor();
  await enterPin(p,pin);await p.getByText('Настройки сохранены',{exact:true}).waitFor();
  assert.equal(await toggle(p).getAttribute('aria-checked'),'true');
}
async function setup(p,password,pin){await toggle(p).click();await finishSetup(p,password,pin);}
async function enableBiometric(p,password,pin,label='Биометрия'){
  await toggle(p,label).click();await p.fill('#password',password);await click(p,'Подключить');
  await enterPin(p,pin);await p.getByText(label==='Face ID'?'Face ID подключён':'Биометрия подключена',{exact:true}).waitFor();
}
async function delay(p,value,pin){
  await p.getByRole('button',{name:/^Автоблокировка/}).click();
  await p.getByRole('radio',{name:value,exact:true}).click();
  await enterPin(p,pin);await p.getByText('Настройки сохранены',{exact:true}).waitFor();
}
module.exports={click,toggle,enterPin,finishSetup,setup,enableBiometric,delay};
