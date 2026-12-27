'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
const release=require('../public/version.json');
run(async({newClient,errors})=>{
  const page=await newClient();
  const main='.fp-settings131[data-page=main]';
  const settings=async p=>{await p.waitForFunction(()=>window.__fpSettings131Installed&&window.FPBack192);await p.evaluate(()=>setView('settings'));await p.locator(main).waitFor();};
  await page.setViewportSize({width:390,height:844});
  await settings(page);
  let nav=await page.evaluate(()=>performance.timeOrigin);
  const sameDocument=async()=>assert.equal(await page.evaluate(()=>performance.timeOrigin),nav,'unexpected document navigation');
  const open=async(name,parent=main)=>{await page.locator(parent+' [data-open="'+name+'"]').click();await page.locator('.fp-settings131[data-page="'+(name==='storage'?'storage167':name)+'"]').waitFor();};
  const back=async parent=>{await page.locator('.fp-settings131-back').click();await page.locator(parent).waitFor();await sameDocument();};
  const nativeBack=async parent=>{await page.evaluate(()=>history.back());await page.locator(parent).waitFor();await sameDocument();};
  const swipe=async()=>page.evaluate(()=>{
    const node=document.querySelector('.fp-settings131-body');
    for(const [type,x] of [['touchstart',12],['touchmove',160],['touchend',160]]){
      const t={identifier:2023,target:node,clientX:x,clientY:220};
      const e=new Event(type,{bubbles:true,cancelable:true});
      Object.defineProperties(e,{touches:{value:type==='touchend'?[]:[t]},changedTouches:{value:[t]}});
      node.dispatchEvent(e);
    }
  });
  assert.equal(await page.locator(main+' [data-open=about] .fp-settings131-value').textContent(),'Build '+release.build);
  await open('about');
  const about='Версия '+release.version+' · Build '+release.build;
  assert.equal(await page.locator('#fpVersion131').textContent(),about);
  await page.evaluate(()=>{const node=document.createElement('span');node.className='fp-settings131-value';node.textContent='Build 299.10';document.body.append(node);});
  await page.waitForTimeout(350);
  assert.equal(await page.locator('#fpVersion131').textContent(),about);
  assert.equal(await page.locator('body > .fp-settings131-value').textContent(),'Build 299.10');
  await page.evaluate(()=>document.querySelector('body > .fp-settings131-value').remove());
  await back(main);
  console.log('PASS 202.3 actual loaded build in Settings/About; legacy bridge does not rewrite labels');
  for(const name of ['notifications','appearance','storage','about','profile','privacy','devices200']){
    await open(name);
    if(name==='devices200')await page.getByText('Гостевой профиль',{exact:true}).waitFor();
    await back(main);
    await open(name);await nativeBack(main);
    await open(name);await swipe();await page.locator(main).waitFor();await sameDocument();
  }
  await open('privacy');await open('blacklist','.fp-settings131[data-page=privacy]');
  await nativeBack('.fp-settings131[data-page=privacy]');await nativeBack(main);
  console.log('PASS 202.3 buttons, system Back and edge swipes return one level, including devices and blacklist');
  // A delayed swipe must not act on the newly mounted parent or another screen.
  await open('about');
  await page.evaluate(()=>{
    const node=document.querySelector('.fp-settings131-body');
    for(const [type,x] of [['touchstart',12],['touchmove',160],['touchend',160]]){
      const touch={identifier:2,target:node,clientX:x,clientY:220},e=new Event(type,{bubbles:true,cancelable:true});
      Object.defineProperties(e,{touches:{value:type==='touchend'?[]:[touch]},changedTouches:{value:[touch]}});node.dispatchEvent(e);
    }
    document.querySelector('.fp-settings131-back').click();
    document.querySelector('[data-open=appearance]').click();
  });
  await page.waitForTimeout(400);
  await page.locator('.fp-settings131[data-page=appearance]').waitFor();await sameDocument();
  await back(main);
  console.log('PASS 202.3 pending edge swipe cannot pop a different settings screen');
  await page.setViewportSize({width:1100,height:760});await open('about');await nativeBack(main);
  console.log('PASS 202.3 desktop Back stays in the same document');
  await page.reload();await settings(page);
  const nextNav=await page.evaluate(()=>performance.timeOrigin);assert.notEqual(nextNav,nav);nav=nextNav;
  await open('privacy');await open('blacklist','.fp-settings131[data-page=privacy]');
  await nativeBack('.fp-settings131[data-page=privacy]');await nativeBack(main);
  console.log('PASS 202.3 after a real reload the history guard belongs to the new document');
  const offline=await newClient(p=>p.route('**/version.json',r=>r.abort()));
  await settings(offline);await offline.locator('[data-open=about]').click();
  assert.equal(await offline.locator('#fpVersion131').textContent(),about);
  assert.equal(await offline.evaluate(()=>FPBoot152.version().build),release.build);
  console.log('PASS 202.3 unavailable version.json uses the HTML release cache id');
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
