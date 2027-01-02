'use strict';
// Exercise the real event-boundary callback and per-tab navigation helpers
// in a small VM. Not a browser/WebKit/gesture integration test.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(require('node:path').join(__dirname,'..','public',f),'utf8');
const handlers=new Map();
class Element{
 constructor(selectors=[]){this.selectors=selectors;}
 closest(query){return query.split(',').some(s=>this.selectors.includes(s))?this:null;}
}
let groupOpen=true;
const document={addEventListener:(type,fn)=>handlers.set(type,fn),querySelector:()=>groupOpen?{}:null};
const window={addEventListener(){}};
vm.runInNewContext(read('browser-boundary207.js'),{window,document,Element});
for(const event of ['contextmenu','dragstart','selectstart']){
 const dispatch=(selectors,cancelable=true)=>{
  const e={target:new Element(selectors),cancelable,preventDefault(){this.defaultPrevented=true;}};
  handlers.get(event)(e);return !!e.defaultPrevented;
 };
 for(const selector of ['.fp-g230-overlay','.fp-g230-list-row','#fp-g230-global-results','.fp-g230-create-chooser','dialog','.message-context-root','#mediaViewerRoot','.fp-forward214-overlay','.fp221-modal','.fp-profile144-overlay','.fp-reaction-details188-overlay'])assert(dispatch([selector]),selector);
 assert(!dispatch(['.fp-g230-overlay','textarea']));assert(!dispatch(['dialog','input']));assert(!dispatch(['.fp-g230-overlay','select']));
 assert(!dispatch(['.fp-g230-overlay'],false));groupOpen=false;assert(dispatch(['dialog']));assert(dispatch(['#sidebar']));assert(dispatch([]));groupOpen=true;
 if(event==='dragstart')assert(!dispatch(['[draggable="true"]']));
 else assert(dispatch(['[draggable="true"]']));
}
console.log('PASS 230 browser-default callback cancels defaults across chat types, application screens and portals without swallowing editor events');
const source=read('app.js'),start=source.indexOf('const reloadChatKey230='),end=source.indexOf('function setView(v)',start);
assert(start>=0&&end>start);
const disk=new Map(),local=new Map([['fpchat:account200','a'],['fpchat:device-id','device']]);
let type='reload';
const catalogWindow={addEventListener(){}};vm.runInNewContext(read('room-media191.js'),{window:catalogWindow});
const app={state:{view:'chats',roomId:null},els:{appRoot:{dataset:{pane:'list'}}},window:{FPRoomMedia191:catalogWindow.FPRoomMedia191,FPGroups230:{isOpen:()=>false},FPRoomContext170:{pending:()=>null}},
 STORAGE:{deviceId:'fpchat:device-id'},localStorage:{getItem:k=>local.get(k)},sessionStorage:{setItem:(k,v)=>disk.set(k,v),getItem:k=>disk.get(k),removeItem:k=>disk.delete(k)},
 performance:{getEntriesByType:()=>[{type}]},parseChat:()=>null};
const helpers=vm.createContext(app);vm.runInContext('let navigationEpoch207=0;'+source.slice(start,end),helpers);
const execute=s=>vm.runInContext(s,helpers);
for(const kind of ['room','group']){execute(`rememberReloadChat230('${kind}','test123')`);assert.equal(execute('readReloadChat230().kind'),kind);}
local.set('fpchat:account200','b');assert.equal(execute('readReloadChat230()'),null);local.set('fpchat:account200','a');
type='navigate';assert.equal(execute('readReloadChat230()'),null);type='reload';
execute('pendingGroupReload230=readReloadChat230()');assert.equal(execute('takeGroupReload230().id'),'test123');assert.equal(execute('takeGroupReload230()'),null);
execute('pendingGroupReload230=readReloadChat230()');app.state.view='settings';assert.equal(execute('takeGroupReload230()'),null);app.state.view='chats';
execute('pendingGroupReload230=readReloadChat230();rememberReloadChat230(null)');assert.equal(execute('readReloadChat230()'),null);assert.equal(execute('takeGroupReload230()'),null);
console.log('PASS 230 reload metadata scoped to tab/account, only reload, one-shot restore, explicit navigation invalidates');
