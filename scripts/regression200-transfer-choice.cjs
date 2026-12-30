'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {webcrypto}=require('node:crypto');
const C=require('../public/domain-migration-contract195.js');
class Storage {
  get length(){return Object.keys(this).length;}
  key(i){return Object.keys(this)[i]??null;}
  getItem(key){return Object.hasOwn(this,key)?this[key]:null;}
  setItem(key,value){this[key]=String(value);}
  removeItem(key){delete this[key];}
}
const localStorage=new Storage(),window={FPDomainMigrationContract195:C};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/account-core200.js'),'utf8'),
  {window,localStorage,location:{pathname:"/"},crypto:webcrypto,TextEncoder,TextDecoder});
const A=window.FPAccount200;
const principal='main-device',linked='linked-device',foreign='not-linked';
const take='AAAAAAAAAAAAAAAA',skip='BBBBBBBBBBBBBBBB',priv='CCCCCCCCCCCCCCCC',unknown='DDDDDDDDDDDDDDDD';
const put=(key,value)=>localStorage.setItem(key,JSON.stringify(value));
localStorage.setItem(A.ID,principal);
localStorage.setItem(A.NICK,'Гость');
for(const [room,deviceId,mode206] of [[take,linked,'private-sync'],[skip,principal,'direct'],[priv,principal,'private'],[unknown,foreign,'direct']])
  put('fpchat:room:'+room,{deviceId,secret:'fixture-only',mode206});
put('fpchat:active-chats',[take,skip,priv,unknown].map(roomId=>({roomId})));
put('fpchat:room-names',{[take]:'Перенести',[skip]:'Оставить'});
put('fpchat:chat-request-pending-rooms:v1',{[skip]:{roomId:skip,deviceId:principal,secret:'fixture-only'}});
put(A.CONTACTS,[take,skip]);put(A.FAVORITES,[skip]);
// A promotion may race with a metadata update for the same participant.
const active={deviceId:principal,secret:'same',mode206:'direct'},k='room/'+take,w='pending/'+take;
const partial={deviceId:principal,secret:'same',roomId:take};
const after=A.merge({[w]:partial},{[k]:active},{[w]:{...partial,recoveryCode:'saved'}});
assert.equal(after[k].recoveryCode,'saved');assert(!after[w]);
for(const change of [{secret:'other'},{deviceId:linked},{mode206:'private-sync'}]){
  const remote={[k]:{...active,...change},nick:'old'},conflicts=new Set();
  const merged=A.merge({[k]:active},{[k]:active,nick:'new'},remote,conflicts);
  assert(conflicts.has(take));assert.equal(merged[k],remote[k]);assert.equal(merged.nick,'new');
}
console.log('PASS metadata promotion keeps recovery and isolates different keys, identities and modes');
const original=C.guestSnapshot(localStorage);
const verified={deviceId:linked,room:take};
const plan={data:A.capture([linked]),rooms:[verified]};
const selected=A.selectRegistration(plan,[skip]);
assert.deepEqual(Array.from(selected.localOnly),[skip]);
assert.equal(selected.rooms[0],verified);
for(const field of ['room','pending','name','listed','contact','favorite']){
  assert.equal(selected.data[field+'/'+skip],undefined);
}
for(const room of [priv,unknown])assert.equal(selected.data['room/'+room],undefined);
assert.equal(selected.data['room/'+take].deviceId,linked);
assert.equal(A.selectRegistration(plan,[take,skip]).rooms.length,0);
assert.equal(A.selectRegistration(plan,[]).data['room/'+skip].deviceId,principal);
const imported={deviceId:foreign,room:unknown};
assert.equal(A.capture([], [imported])['room/'+unknown].deviceId,foreign);
assert.equal(A.capture([], [{deviceId:foreign,room:take}])['room/'+unknown],undefined);
const injected={...selected.data,['room/'+unknown]:{deviceId:foreign,secret:'test'}};
assert.throws(()=>A.validate(injected,principal,[linked],[{deviceId:foreign,room:skip}]),/INVALID_PROFILE/);
const fullPlan={data:A.capture([linked]),rooms:[verified,{deviceId:linked,room:skip}],available:[verified]};
assert.equal(A.selectRegistration(fullPlan,[skip]).rooms.length,0);
assert.deepEqual(C.guestSnapshot(localStorage),original);
C.installAccountKeepingRooms(localStorage,original,'test-account',principal,'Тест','',selected.localOnly);
assert.equal(A.capture([linked])['room/'+skip],undefined);
assert.equal(A.capture([linked])['room/'+take].deviceId,linked);
assert.equal(localStorage.getItem('fpchat:room:'+skip),original.get('fpchat:room:'+skip));
assert.equal(localStorage.getItem('fpchat:active-chats'),original.get('fpchat:active-chats'));
assert.equal(localStorage.getItem(A.CONTACTS),original.get(A.CONTACTS));
console.log('PASS opt-outs leave guest storage untouched and stay out of later account sync');

// A page being replaced must not begin a new background sync.
const listeners=new Map(),document={hidden:false,addEventListener:(name,cb)=>listeners.set(name,cb)};
const lifecycle={FPDomainMigrationContract195:C,addEventListener:document.addEventListener};
let syncs=0;
const navigator={locks:{request(){syncs++;return new Promise(()=>{});}}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/account-core200.js'),'utf8'),
  {window:lifecycle,localStorage,location:{pathname:"/"},sessionStorage:new Storage(),document,navigator,TextEncoder,TextDecoder,clearTimeout,setInterval:()=>{}});
lifecycle.FPAccount200.start();
document.hidden=true;listeners.get('visibilitychange')();listeners.get('pagehide')();
document.hidden=false;listeners.get('online')();
assert.equal(syncs,0);
listeners.get('pageshow')({persisted:true});assert.equal(syncs,1);
console.log('PASS no sync starts on page teardown, restored pages resume sync');
