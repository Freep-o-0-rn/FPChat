'use strict';
// Real Chromium/UI and Web Crypto; isolated transport and session-install
// fixture. Full end-to-end DB scenarios remain in regression200-*.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const wizard=require('./account-registration-steps.cjs');
const root=path.join(__dirname,'../public'), registrations=[],installed=[];
let rejectNext=false;
const jpegPrefix='data:image/jpeg;base64,';
const onePixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2YsAAAAASUVORK5CYII=','base64');
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost').pathname;
  function json(value,status=200){res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(value));}
  if(req.method==='POST'){
    let body='';for await(const chunk of req)body+=chunk;const b=JSON.parse(body||'{}');
    if(url==='/api/profile/unused-guest')return json({unused:true});
    if(url==='/api/accounts200/guest')return json({ok:true,room:null,username:'',canEnroll:true,registered:false});
    if(url==='/api/accounts200/check-login')return json({ok:true,status:b.login==='taken'?'taken':'free'});
    if(url==='/api/accounts200/fresh')return json({ok:true,principal:crypto.randomUUID(),ticket:'fixture'});
    if(url==='/api/accounts200/register'){
      if(rejectNext){rejectNext=false;return json({ok:false,code:'USERNAME_TAKEN'},409);}
      registrations.push(b);return json({ok:true,account:crypto.randomUUID(),principal:b.principal,vault:b.vault});
    }
    if(url==='/test-installed'){installed.push(b);return json({ok:true});}
    if(url==='/api/accounts200/finish-clean')return json({ok:true});
    return json({ok:false,code:'UNEXPECTED'},400);
  }
  if(url==='/account'){
    res.setHeader('content-type','text/html;charset=utf-8');
    return res.end(fs.readFileSync(path.join(root,'account200.html'),'utf8').replace('<script defer src="/account200.js','<script defer src="/test-adapter.js"></script><script defer src="/account200.js'));
  }
  if(url==='/test-adapter.js'){
    res.setHeader('content-type','application/javascript');
    return res.end(`const real=window.FPAccount200; window.FPAccount200={...real,remember:async(result,raw)=>{
      const value=await real.open(raw,real.vaultContext(result.principal),result.vault);
      await fetch('/test-installed',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
    }};`);
  }
  if(url==='/account-assets/webauthn.js'||url==='/icons/icon-192x192.png'||url==='/'){res.end('');return;}
  const name=url.slice(1);if(!['account200.js','account200.css','glass202.css','account-core200.js','domain-migration-contract195.js','profile-lock195.js'].includes(name)){res.writeHead(404);return res.end();}
  res.setHeader('content-type',name.endsWith('.css')?'text/css':'application/javascript');res.end(fs.readFileSync(path.join(root,name)));
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  let browser;
  try{
    browser=await chromium.launch({headless:true,...(process.env.FPCHAT_TEST_CHROMIUM?{executablePath:process.env.FPCHAT_TEST_CHROMIUM}:{})});
    const make=async(width,dark=false)=>{
      const context=await browser.newContext({viewport:{width,height:740},colorScheme:dark?'dark':'light'});
      const p=await context.newPage();p.setDefaultTimeout(8000);
      p.on('pageerror',e=>console.error('Wizard page error:',e));
      await p.goto(origin+'/account?mode=register');await wizard.step(p,'name');return p;
    };
    const fit=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
      [...document.querySelectorAll('form,label,select')].every(e=>e.scrollWidth<=e.clientWidth+1)));
    const p=await make(320);
    assert.equal(await p.locator('#login,#newPassword,#question,#avatar').count(),0);
    await wizard.identity(p,'V');await fit(p);
    await p.fill('#login','taken');await wizard.submit(p);await p.locator('#status').filter({hasText:'занят'}).waitFor();
    await wizard.login(p,'a');await p.fill('#newPassword','short');await p.fill('#repeat','short');await wizard.submit(p);
    await p.locator('#status').filter({hasText:'от 6 до 256'}).waitFor();
    await p.fill('#newPassword','a-long-password');await p.fill('#repeat','different');await wizard.submit(p);
    await p.locator('#status').filter({hasText:'не совпадают'}).waitFor();
    await wizard.button(p,'Назад');await wizard.step(p,'login');assert.equal(await p.inputValue('#login'),'a');
    await wizard.button(p,'Назад');await wizard.step(p,'name');assert.equal(await p.inputValue('#name'),'V');
    await wizard.submit(p);await wizard.submit(p);await wizard.step(p,'password');
    assert.equal(await p.inputValue('#newPassword'),'a-long-password');await wizard.password(p,'a-long-password');
    assert.equal(await p.locator('#questionTemplate option').count(),7);
    await p.selectOption('#questionTemplate',{label:'Название улицы, на которой вы выросли'});
    assert(!(await p.locator('#question').isVisible()));
    await p.selectOption('#questionTemplate','custom');assert(await p.locator('#question').isVisible());
    await wizard.question(p,'Q','z');await fit(p);
    await wizard.button(p,'Назад');await wizard.step(p,'recovery');assert.equal(await p.inputValue('#question'),'Q');assert.equal(await p.inputValue('#answer'),'z');
    await wizard.submit(p);await wizard.step(p,'avatar');
    await p.locator('#avatar').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:onePixel});
    await p.waitForFunction(()=>document.querySelector('.registration-avatar206 img').src.startsWith('data:image/jpeg'));
    await fit(p);
    rejectNext=true;await wizard.submit(p);await wizard.step(p,'login');
    await p.locator('#status').filter({hasText:'занят'}).waitFor();assert.equal(registrations.length,0);
    await wizard.login(p,'b');assert.equal(await p.inputValue('#newPassword'),'a-long-password');await wizard.submit(p);
    await wizard.step(p,'recovery');assert.equal(await p.inputValue('#answer'),'z');await wizard.submit(p);
    await wizard.step(p,'avatar');assert((await p.locator('.registration-avatar206 img').getAttribute('src')).startsWith(jpegPrefix));
    await wizard.submit(p);await p.waitForURL(origin+'/');
    assert.equal(registrations.length,1);assert.equal(registrations[0].login,'b');
    assert.equal(registrations[0].name,'V');assert.equal(registrations[0].challenge.question,'Q');
    assert(registrations[0].publishedPhoto.startsWith(jpegPrefix));assert(!('answer' in registrations[0]));
    assert.equal(installed[0].avatar,registrations[0].publishedPhoto);
    console.log('PASS short name/login/question/answer, real photo crop, back navigation and final-login race');
    const q=await make(393,true);await wizard.identity(q,'А');await wizard.login(q,'c');await wizard.password(q,'long-other-password');
    await wizard.key(q);await fit(q);assert.equal((await q.locator('textarea').inputValue()).length,43);
    await wizard.submit(q);assert.equal(registrations.length,1);
    await q.check('#keySaved');await wizard.submit(q);await q.waitForURL(origin+'/');
    assert.equal(registrations.length,2);assert(!registrations[1].challenge);
    assert.equal(registrations[1].publishedPhoto,'');assert.equal(installed[1].avatar,'');
    console.log('PASS optional avatar skip, key confirmation, dark mode and 320/393px layouts');
  }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
