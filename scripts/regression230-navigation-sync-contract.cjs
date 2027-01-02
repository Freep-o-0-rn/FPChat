'use strict';
// VM/code contracts; not a claim about OS/browser input or pixels.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(require('node:path').join(__dirname,'..','public',f),'utf8');
(async()=>{
 let history=0,mutations=0,group=0,catalog=0,sockets=0,resume=0,reconnect=0,live=true,release;
 const api={enabled:()=>true,activeId:()=> 'g',refresh:async()=>{catalog++;return true;},syncCurrent:async(id,options)=>{assert.equal(id,'g');group++;return true;}};
 const window={FPGroups230:api,FPMessageActions206:{syncRoom:async()=>{mutations++;return true;}}};
 const context={window,state:{ws:null},document:{visibilityState:'visible'},navigator:{onLine:true},WebSocket:{OPEN:1},
 getSessionDeviceId:()=> 'd',ensureWsConnected:async()=>{sockets++;return true;},flushPendingReads:()=>{},
 syncRoomAfterReconnect:async()=>{history++;return release?new Promise(r=>release=r):true;},
 syncAllRoomsAfterReconnect:async()=>{reconnect++;return true;},startAppSessionSync:async opt=>{assert.equal(opt.resume,true);resume++;return true;}};
 vm.runInNewContext(read('sync-coordinator176.js'),context);const sync=window.FPSyncCoordinator176;
 assert.equal(await sync.refreshConversation({kind:'room',id:'r',deviceId:'d',current:()=>live}),true);
 assert.equal(history,1);assert.equal(mutations,1);
 assert.equal(await sync.refreshConversation({kind:'group',id:'g',current:()=>live}),true);
 assert.equal(group,1);assert.equal(history,1);assert.equal(sockets,2);
 context.navigator.onLine=false;assert.equal(await sync.refreshConversation({kind:'group',id:'g',current:()=>live}),false);assert.equal(group,1);context.navigator.onLine=true;
 release=true;const flight=sync.refreshConversation({kind:'room',id:'r',deviceId:'d',current:()=>live});
 live=false;release(true);assert.equal(await flight,false);assert.equal(mutations,1,'stale room must not recover mutations');release=null;live=true;
 assert.equal(await sync.syncAfterReconnect('d'),true);assert.equal(reconnect,1);assert.equal(group,2);assert.equal(catalog,1);
 assert.equal(await sync.syncAfterResume(),true);assert.equal(resume,1);assert.equal(group,3);assert.equal(catalog,2);
 api.refresh=async()=>false;assert.equal((await sync.refreshGroups()).ok,false);
 console.log('PASS 230.0.14 room/group common refresh, offline/stale guard, resume/reconnect and catalogue delegation');

 const app=read('app.js'),a=app.indexOf('const reloadChatKey230='),b=app.indexOf('function setView(v)',a);
 const disk=new Map(),storage=new Map([['fpchat:account200','a'],['fpchat:device-id','d']]);
 let section='appearance',type='reload',activeGroup=null,groupTab='links',roomTab='video';
 const catalogContext={window:{addEventListener(){}}};vm.runInNewContext(read('room-media191.js'),catalogContext);
 const nav={window:{FPGroups230:{activeId:()=>activeGroup,isOpen:()=>!!activeGroup,reloadPanel:()=>groupTab},FPRoomMedia191:{...catalogContext.window.FPRoomMedia191,reloadPanel:()=>roomTab},FPRoomContext170:{pending:()=>null}},
 state:{view:'chats',roomId:'r'},els:{appRoot:{dataset:{pane:'list'}}},STORAGE:{deviceId:'fpchat:device-id'},
 document:{querySelector:()=>({dataset:{page:section}})},localStorage:{getItem:k=>storage.get(k)},sessionStorage:{getItem:k=>disk.get(k),setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)},performance:{getEntriesByType:()=>[{type}]},parseChat:()=>null};
 const c=vm.createContext(nav);vm.runInContext('let navigationEpoch207=0;'+app.slice(a,b),c);
 const run=s=>vm.runInContext(s,c);
 run("rememberReloadChat230('room','r');checkpointReload230()");assert.equal(run('readReloadChat230().panel'),'video');
 roomTab='links';run('checkpointReload230()');assert.equal(run('readReloadChat230().panel'),'links');
 roomTab='unsafe';run('checkpointReload230()');assert.equal(run('readReloadChat230().panel'),undefined);
 nav.state.roomId=null;activeGroup='g';run("rememberReloadChat230('group','g');checkpointReload230()");assert.equal(run('readReloadChat230().panel'),'links');
 for(const kind of ['image','video','file','audio','checklist']){groupTab=kind;run('checkpointReload230()');assert.equal(run('readReloadChat230().panel'),kind);}
 activeGroup=null;nav.state.view='settings';run('checkpointReload230()');assert.equal(run('readReloadChat230().page'),'appearance');
 section='devices218-detail';run('checkpointReload230()');assert.equal(run('readReloadChat230().page'),'main','unsafe detail falls back to main');
 type='navigate';assert.equal(run('readReloadChat230()'),null);type='reload';storage.set('fpchat:account200','b');assert.equal(run('readReloadChat230()'),null);
 console.log('PASS 230.0.14 reload metadata: room/group tabs and allowlisted settings, account/tab binding, deny unsafe details');

 const routeFrom=app.indexOf('function parseConversationLink230('),routeTo=app.indexOf('function showNoRoomAccess230(',routeFrom);
 const linkCtx=vm.createContext({location:{origin:'https://fpchat.test'},URL,URLSearchParams});
 vm.runInContext(app.slice(routeFrom,routeTo),linkCtx);
 const parse=url=>vm.runInContext('parseConversationLink230('+JSON.stringify(url)+')',linkCtx);
 assert.equal(parse('https://fpchat.test/chat/ABCDEFGHIJKLMNOP').kind,'room');
 assert.equal(parse('https://fpchat.test/i/abcdefghijklmnop').kind,'invite');
 assert.equal(parse('https://fpchat.test/#groupInvite230='+'a'.repeat(43)).kind,'group-invite');
 assert.equal(parse('https://outside.test/chat/ABCDEFGHIJKLMNOP'),null);
 assert.equal(parse('https://fpchat.test/chat/ABCDEFGHIJKLMNOP?push=1'),null);
 assert.equal(parse('https://fpchat.test/i/abcdefghijklmnop#old'),null);
 console.log('PASS 230.0.14 same-origin link recognition; external, push and legacy URL excluded');
 const src=read('groups230.js'),start=src.indexOf('  function sync(s,force=false)'),end=src.indexOf('  async function syncWorker',start);
 let worker=0,finish,valid=true;
 const groupCtx=vm.createContext({document:{hidden:false},navigator:{onLine:true},valid:()=>valid,clearTimeout(){},syncWorker:()=>{worker++;return new Promise(r=>finish=r);}});
 vm.runInContext(src.slice(start,end),groupCtx);
 groupCtx.s={};const first=vm.runInContext('sync(s,true)',groupCtx),second=vm.runInContext('sync(s,true)',groupCtx);
 assert.equal(first,second);assert.equal(worker,1);finish(true);assert.equal(await first,true);assert.equal(groupCtx.s.syncFlight,null);
 valid=false;assert.equal(await vm.runInContext('sync(s,true)',groupCtx),false);assert.equal(worker,1);
 const swipe=read('swipe-fix.js');
 assert(swipe.includes('consumeNativeBack()')&&swipe.includes('t.clientX<=EDGE_PX||t.clientX>=innerWidth-EDGE_PX'));
 assert(app.includes('consumeNativeBack?.()'));assert(!swipe.includes('location.reload'));
 assert(read('room-open170.js').includes('++navigationEpoch207'));
 assert(src.includes('window.dispatchConversationPush230?.(target)'));assert(!src.includes("navigator.serviceWorker.addEventListener('message'"));
 console.log('PASS 230.0.14 shared group in-flight result, stale denial, single conversation push receiver and edge/pull source guards');
})().catch(e=>{console.error(e);process.exitCode=1;});
