'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const {spawn} = require('node:child_process');
let playwright;
try { playwright = require('playwright'); }
catch { playwright = require(path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES || '', 'playwright')); }

// Historical browser tests that start a new guest explicitly select the
// guest entry on Build 205. On earlier builds, continue the original boot.
async function chooseGuestIfWelcome(page) {
  await page.waitForFunction(() => document.querySelector('.welcome205') ||
    window.FPBoot152 || window.FPMediaSend170 || window.FPVoice);
  if(await page.locator('.welcome205').count())await page.getByRole('button',{name:'Продолжить как гость',exact:true}).click();
}
exports.chooseGuestIfWelcome=chooseGuestIfWelcome;

exports.run = async function run(task,{engine='chromium',hostname='127.0.0.1'}={}) {
  const root = process.env.FPCHAT_TEST_ROOT || path.resolve(__dirname, '..');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fpchat-174-'));
  const probe = net.createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const server = spawn(process.env.FPCHAT_TEST_NODE || process.execPath,
    ['server.js'], {
      cwd:root, env:{...process.env, APP_HOST:'127.0.0.1', APP_PORT:String(port), DATABASE_PATH:path.join(temp,'test.sqlite'), FPCHAT_AUDIT_KEY_FILE:path.join(temp,'audit.key'), FPCHAT_UPLOAD_DIR:path.join(temp,'uploads'), VAPID_PUBLIC_KEY:'', VAPID_PRIVATE_KEY:''},
      stdio:['ignore','pipe','pipe']
    });
  let browser;
  try {
    await new Promise((resolve,reject) => {
      const timer = setTimeout(() => reject(Error('Server startup timeout')), 15000);
      server.stdout.on('data', chunk => { if (chunk.toString().includes('FPChat listening')) {clearTimeout(timer);resolve();} });
      server.stderr.on('data', chunk => process.stderr.write(chunk));
      server.once('error', reject);
      server.once('exit', code => {clearTimeout(timer);reject(Error(`Server exited: ${code}`));});
    });
    browser = engine==='webkit' ? await playwright.webkit.launch({headless:true}) : await playwright.chromium.launch({headless:true, executablePath:process.env.BROWSER_EXECUTABLE_PATH || undefined, args:['--no-sandbox','--disable-dev-shm-usage',...(process.env.FPCHAT_TEST_FAKE_MIC==='1'?['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']:[])]});
    const errors = [];
    const origin = `http://${hostname}:${port}`;
    const newClient = async (prepare) => {
      const page = await browser.newPage({viewport:{width:1100,height:760}});
      page.on('pageerror', error => errors.push(error.message));
      page.on('dialog', dialog => dialog.dismiss());
      if(prepare)await prepare(page);
      await page.goto(origin);
      await chooseGuestIfWelcome(page);
      await page.waitForFunction(() => window.FPMediaSend170 && window.FPVoice && window.FPViewport173 && !document.getElementById('bootHold152'));
      return page;
    };
    await task({browser,newClient,origin,errors,temp,root});
  } finally {
    if (browser) await browser.close();
    if (server.exitCode === null) {server.kill();await new Promise(resolve => server.once('exit',resolve));}
    fs.rmSync(temp,{recursive:true,force:true});
  }
};
