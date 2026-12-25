'use strict';
const assert=require('node:assert/strict');
const Database=require('better-sqlite3');
const {installLocations194}=require('../src/message-locations194');
const db=new Database(':memory:');
db.exec(`CREATE TABLE rooms(id INTEGER PRIMARY KEY,public_id TEXT,status TEXT);
CREATE TABLE participants(id INTEGER PRIMARY KEY,room_id INTEGER,device_id TEXT,display_name TEXT,access_revoked INTEGER DEFAULT 0);
CREATE TABLE messages(id INTEGER PRIMARY KEY,room_id INTEGER,sender_id INTEGER,ciphertext TEXT,iv TEXT,type TEXT,client_message_id TEXT,status TEXT,reply_to_message_id INTEGER,deleted_for_all INTEGER DEFAULT 0);
CREATE TABLE message_hidden(room_id INTEGER,message_id INTEGER,device_id TEXT);
INSERT INTO rooms VALUES(1,'r1','open'),(2,'r2','open');
INSERT INTO participants VALUES(1,1,'author','Author',0),(2,1,'peer','Peer',0),(3,2,'outsider','Other',0);`);
const q={
  findRoomByPublicId:db.prepare('SELECT * FROM rooms WHERE public_id=?'),
  findParticipant:db.prepare('SELECT * FROM participants WHERE room_id=? AND device_id=? AND access_revoked=0'),
  findMessageByClientId:db.prepare('SELECT * FROM messages WHERE room_id=? AND sender_id=? AND client_message_id=?'),
  createMessage:db.prepare("INSERT INTO messages(room_id,sender_id,ciphertext,iv,type,client_message_id,status,reply_to_message_id) VALUES(?,?,?,?,?,?,'sent',?)"),
  findMessageById:db.prepare('SELECT * FROM messages WHERE id=? AND room_id=?')
};
const routes=new Map(),events=[],pushes=[];
const app={};
for(const method of ['get','post','patch'])app[method]=(p,f)=>routes.set(method+' '+p,f);
let blocked=false;
installLocations194({app,db,q,isRoomOpen:r=>r.status==='open',userBlocks:{roomSendGuard:()=>({ok:!blocked})},sendToRoomParticipants:(room,event)=>events.push(event),broadcastRoomMessage:()=>{},broadcastUnreadState:()=>{},messageToDto:m=>m,sendPushForMessage:p=>pushes.push(p)});
const create='/api/rooms/:publicId/locations',item='/api/rooms/:publicId/messages/:messageId/location';
function call(method,path,{room='r1',id,device='author',body={}}={}){
  let status=200,result;
  const req={params:{publicId:room,messageId:id},body:method==='get'?{}:{...body,deviceId:device},query:{deviceId:device}};
  const res={set(){return this;},status(s){status=s;return this;},json(v){result=v;return this;}};
  routes.get(method+' '+path)(req,res,e=>{throw e;});
  return {status,...result};
}
const envelope=x=>({iv:x.repeat(16),ciphertext:x.repeat(24)});
const body={type:'live_location',minutes:15,clientMessageId:'00000000-0000-4000-8000-000000000001',title:envelope('A'),point:envelope('B')};
const created=call('post',create,{body});assert.equal(created.status,201);const id=created.message.id;
assert.equal(call('post',create,{body}).status,200);
assert.equal(db.prepare('SELECT COUNT(*) n FROM messages').get().n,1);
assert.equal(call('get',item,{id,device:'peer'}).location.revision,0);
assert.equal(call('get',item,{id,device:'outsider'}).status,403);
assert.equal(call('get',item,{id,device:'outsider',room:'r2'}).status,404);
assert.equal(call('patch',item,{id,device:'peer',body:{op:'update',revision:0,point:envelope('C')}}).status,403);
const updated=call('patch',item,{id,body:{op:'update',revision:0,point:envelope('C')}});assert.equal(updated.location.revision,1);
assert.equal(call('patch',item,{id,body:{op:'update',revision:0,point:envelope('D')}}).status,409);
assert.equal(db.prepare('SELECT COUNT(*) n FROM message_locations194').get().n,1);
assert.equal(JSON.parse(db.prepare('SELECT session_json FROM message_locations194').get().session_json).point.iv,envelope('C').iv);
assert.equal(pushes[0].preview,'');assert.equal(events[0].point,undefined);
db.prepare('INSERT INTO message_hidden VALUES(1,?,?)').run(id,'peer');assert.equal(call('get',item,{id,device:'peer'}).status,404);
blocked=true;assert.equal(call('patch',item,{id,body:{op:'update',revision:1,point:envelope('D')}}).status,403);
const stopped=call('patch',item,{id,body:{op:'stop',revision:1}});assert.equal(stopped.location.status,'stopped');
blocked=false;assert.equal(call('patch',item,{id,body:{op:'update',revision:2,point:envelope('D')}}).status,409);
db.prepare('UPDATE messages SET deleted_for_all=1 WHERE id=?').run(id);assert.equal(call('get',item,{id}).status,404);assert.equal(db.prepare('SELECT COUNT(*) n FROM message_locations194').get().n,0);
// Future group membership: fixture only, no production group-chat implementation.
db.prepare("INSERT INTO participants VALUES(4,1,'third','Third',0)").run();
const make=(device,n)=>call('post',create,{device,body:{...body,clientMessageId:'00000000-0000-4000-8000-00000000000'+n,point:envelope('E')}}).message.id;
const ids=[make('author',2),make('peer',3),make('third',4)];
const list=(device='author')=>call('get',create,{device});
assert.equal(list().items.length,3);
assert.equal(list('peer').items.find(x=>x.own).name,'Peer');
assert.equal(list('outsider').status,403);
assert.equal(call('get',create,{device:'outsider',room:'r2'}).items.length,0);
assert.equal(call('patch',item,{id:ids[1],device:'author',body:{op:'update',revision:0,point:envelope('F')}}).status,403);
for(const [i,device] of ['author','peer','third'].entries()){
  assert.equal(call('patch',item,{id:ids[i],device,body:{op:'update',revision:0,point:envelope('G')}}).location.revision,1);
}
assert(list().items.every(x=>x.revision===1&&x.point.iv===envelope('G').iv));
call('patch',item,{id:ids[0],device:'author',body:{op:'stop',revision:1}});
assert.deepEqual(list().items.map(x=>x.messageId).sort((a,b)=>a-b),ids.slice(1));
db.prepare("INSERT INTO message_hidden VALUES(1,?,'peer')").run(ids[2]);
assert.equal(list('peer').items.length,1);
db.prepare("UPDATE participants SET access_revoked=1 WHERE id=4").run();
assert.equal(list().items.length,1);
assert.equal(list('third').status,403);
console.log('PASS three-participant room feed, independent updates/stop, authorization, hidden and revoked');
db.close();console.log('PASS location server persistence, room authorization, idempotency, revisions, stop, deletion and push privacy');
