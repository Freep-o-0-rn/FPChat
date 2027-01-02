'use strict';
// Run the production preference owner and update functions with controlled
// browser APIs. No real DOM, layout, touch input or service worker is simulated.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(require('node:path').join(__dirname,'..','public',f),'utf8');
const storage=(data={})=>{const values=new Map(Object.entries(data));return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};};
const localStorage=storage({'fpchat:appearance215':JSON.stringify({font:21,radius:12,wallpaper:'geometry',alwaysRead:true})});
function appearance(){
  const tokens=new Map(),root={dataset:{},style:{setProperty:(k,v)=>tokens.set(k,v),removeProperty:k=>tokens.delete(k)},classList:{toggle(){}}};
  const window={addEventListener(){},dispatchEvent(){}};
  const document={documentElement:root,querySelector:()=>null,addEventListener(){}};
  vm.runInNewContext(read('appearance215.js'),{window,document,localStorage,matchMedia:()=>({matches:false,addEventListener(){}}),Event});
  return {api:window.FPAppearance215,root,tokens};
}
const {api,root,tokens}=appearance();
assert.equal(api.prefs().tail,0);assert.equal(root.dataset.fpTail215,'off');
assert.equal(api.prefs().font,21);assert.equal(api.prefs().alwaysRead,true);
for(const [input,expected,px] of [[-1,0,'0px'],[25,25,'1.75px'],[50,50,'3.5px'],[120,100,'7px'],['invalid',0,'0px']]){
  assert.equal(api.set({tail:input}).tail,expected);assert.equal(tokens.get('--fp-tail215'),px);assert.equal(root.dataset.fpTail215,expected?'on':'off');
  if(expected){
    const fill=decodeURIComponent(tokens.get('--fp-tail-fill-start215')),edge=decodeURIComponent(tokens.get('--fp-tail-edge-start215')),mirrored=decodeURIComponent(tokens.get('--fp-tail-fill-end215'));
    assert(fill.includes('<path fill="white"')&&fill.includes(' C ')&&fill.includes(' Q '));
    assert(edge.includes('clipPath')&&edge.includes('stroke-width="2"'));assert(mirrored.includes('scale(-1 1)'));
  }else assert.equal(tokens.get('--fp-tail-fill-start215'),'none');
}
api.set({tail:63});assert.equal(appearance().api.prefs().tail,63);
api.applyTheme('dark');assert.equal(root.dataset.fpTail215,'on');assert.equal(tokens.get('--fp-tail215'),'4.41px');
api.set({font:16,radius:18,tail:0});assert.equal(appearance().api.prefs().tail,0);assert.equal(api.prefs().wallpaper,'geometry');assert.equal(api.prefs().alwaysRead,true);
const settings=read('settings-ui131.js'),css=read('appearance215.css');
assert(settings.indexOf('id="fpTail215"')>settings.indexOf('id="fpRadius215"')&&settings.indexOf('id="fpTail215"')<settings.indexOf('class="fp-appearance215-sample"'));
assert(settings.includes('A.set({font:16,radius:18,tail:0})'));
for(const target of ['#appRoot .fp-chat-message230','body .message-context-copy','.fp-appearance215-sample'])assert(css.includes(target));
assert(css.includes('pointer-events:none')&&css.includes('--fp-tail-fill-end215')&&css.includes('--fp-tail-edge-end215')&&css.includes('-webkit-mask-image:')&&css.includes(':not(.fp-expression221-message,.fp2262-gif-message,.has-next-by-author)'));
console.log('PASS 230.0.11 existing appearance migration, tail clamps/scale, persistence, theme, reset and markup contract');

const source=read('app.js'),start=source.indexOf('function isMainListRefreshSafe207()'),end=source.indexOf('let pushSetupInFlight',start);
assert(start>=0&&end>start);
const disk=storage({'fpchat:app-build':'230.0.10'}),session=storage();
let reloads=0,workerCalls=0,deleted=[],gate=null;
const window={caches:{},FPGroups230:{isOpen:()=>false}};
const document={visibilityState:'visible',activeElement:null,querySelector:()=>null,getElementById:()=>({})};
const app={window,document,state:{view:'chats',roomId:null},els:{appRoot:{dataset:{pane:'list'}}},
  navigator:{serviceWorker:{getRegistrations(){workerCalls++;return gate?gate:Promise.resolve([]);}}},
  caches:{keys:async()=>['fpchat-media-v167','fpchat-media-v999','old-cache'],delete:async key=>deleted.push(key)},
  location:{reload(){reloads++;}},localStorage:disk,sessionStorage:session,APP_BUILD_KEY:'fpchat:app-build',APP_UPDATE_RELOADING_KEY:'fpchat:update-reloading',
  ROOM_SYNC_REQUEST_TIMEOUT_MS:1000,AbortController,setTimeout,clearTimeout,setBootSplashText(){},
  fetch:async()=>({ok:true,json:async()=>({build:'230.0.11'})})};
const ctx=vm.createContext(app);
vm.runInContext('let navigationEpoch207=0,initialNavigation193Done=true,pendingAppBuild207=0,appVersionCheckInFlight=false,appRefreshFlight207=null;'+source.slice(start,end),ctx);
const run=s=>vm.runInContext(s,ctx);
(async()=>{
  app.state.roomId='room';assert.equal(await run('checkAppVersionOnEntry()'),false);
  assert.equal(run('pendingAppBuild207'),'230.0.11');
  app.state.roomId=null;run('++navigationEpoch207');
  assert.equal(await run('checkAppVersionOnEntry()'),false);assert.equal(workerCalls,0);assert.equal(reloads,0);
  assert.equal(disk.getItem('fpchat:app-build'),'230.0.10');
  // Explicit refresh can start but must not finish after any new conversation navigation, even out and back.
  let finish;gate=new Promise(resolve=>finish=resolve);
  const check=run("checkAppVersionOnEntry('refresh')");
  while(!workerCalls)await new Promise(resolve=>setImmediate(resolve));
  run('navigationEpoch207+=2');finish([]);gate=null;
  assert.equal(await check,false);assert.equal(reloads,0);assert.deepEqual(deleted,[]);
  assert.equal(await run("checkAppVersionOnEntry('refresh')"),true);
  assert.equal(reloads,1);assert.deepEqual(deleted,['old-cache']);assert.equal(disk.getItem('fpchat:app-build'),'230.0.11');
  disk.setItem('fpchat:app-build','230.0.10');run('initialNavigation193Done=false');
  assert.equal(await run("checkAppVersionOnEntry('boot')"),true);assert.equal(reloads,2);
  assert(!source.includes('queuePendingAppUpdate207'));
  assert(!read('swipe-fix.js').includes('history.replaceState'));
  console.log('PASS 230.0.11 version detection does not reload, even after Back; stale refresh is invalidated; explicit refresh and cold boot install, media caches preserved');
})().catch(error=>{console.error(error);process.exitCode=1;});
