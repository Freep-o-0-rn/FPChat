'use strict';
// Shared browser-regression driver for the real, step-by-step account form.
const step=(p,key)=>p.locator('#content[data-registration-step="'+key+'"]').waitFor();
const submit=p=>p.locator('#content button[type=submit]').click();
const button=(p,name)=>p.getByRole('button',{name,exact:true}).first().click();
async function identity(p,name){
  const choice=p.getByRole('button',{name:'Перенести данные',exact:true});
  const entry=p.locator('#content:is([data-registration-step=transfer],[data-registration-step=name])');
  await entry.or(choice).first().waitFor();
  if(await choice.isVisible())await choice.click();
  await entry.waitFor();
  if(await p.locator('#content[data-registration-step=transfer]').count())await submit(p);
  await step(p,'name');await p.fill('#name',name);await submit(p);await step(p,'login');
}
async function login(p,value){
  await step(p,'login');await p.fill('#login',value);await submit(p);await step(p,'password');
}
async function password(p,value){
  await step(p,'password');await p.fill('#newPassword',value);await p.fill('#repeat',value);await submit(p);await step(p,'recovery');
}
async function question(p,prompt,answer){
  await step(p,'recovery');await p.selectOption('#questionTemplate','custom');
  await p.fill('#question',prompt);await p.fill('#answer',answer);await submit(p);await step(p,'avatar');
}
async function key(p){
  await step(p,'recovery');await button(p,'Использовать резервный ключ');await submit(p);await step(p,'avatar');
  await button(p,'Пропустить');await step(p,'backup');
}
async function fill(p,name,user,pass,prompt,answer){
  await identity(p,name);await login(p,user);await password(p,pass);await question(p,prompt,answer);
}
module.exports={step,submit,button,identity,login,password,question,key,fill};
