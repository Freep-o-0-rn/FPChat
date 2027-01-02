'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const previews=require('../public/message-preview225.js');
const window={FPMessagePreview225:previews};
vm.runInNewContext(fs.readFileSync(require.resolve('../public/chat-presentation230.js'),'utf8'),{window});
const p=window.FPChatPresentation230;
assert.equal(p.totalUnread([{roomId:'a',unread:2},{roomId:'b',unread:4}],[{id:'g',unread:7}]),13);
assert.equal(p.totalUnread([{roomId:'a',unread:2}],[{id:'g',unread:7}],{groupId:'g'}),2);
assert.equal(p.totalUnread([{roomId:'a',unread:2}],[{id:'g',unread:7}],{roomId:'a'}),7);
assert(p.matchesChatQuery('  АЛИАС  ',['Имя','Алиас']));assert(!p.matchesChatQuery('missing',['Имя']));
for(const [kind,files,expected] of [
  ['text',[],'Сообщение'],['photo_video',[{type:'image/jpeg'}],'Фото'],
  ['photo_video',[{type:'video/mp4'}],'Видео'],['photo_video',[{type:'image/gif'}],'GIF'],
  ['photo_video',[{type:'image/jpeg'},{type:'video/mp4'}],'Фото / видео'],
  ['files',[],'Файл'],['voice',[],'Голосовое сообщение'],['gif_sticker',[],'GIF / стикер'],
  ['checklist',[],'Список'],['location',[],'Геопозиция'],['mixed',[],'Вложения']
])assert.equal(previews.groupSummary({kind,plain:{text:'',files}}),expected,kind);
assert.equal(previews.groupSummary({kind:'location',structured:{type:'live_location'},plain:{text:''}}),'Трансляция геопозиции');
assert.equal(previews.groupSummary({kind:'checklist',plain:{text:'Shopping'}}),'Список: Shopping');
assert.equal(previews.groupSummary({kind:'gif_sticker',plain:{text:'[FPChat221:{"kind":"sticker","id":"abc","pack":"x"}]'}}),'Стикер');
assert.equal(previews.groupSummary({kind:'text',plain:{text:'[FPChat221:broken'}}),'Новое сообщение');
(async()=>{
  let live=true,release,applied=false;const task=p.restoreDraft(()=>live,()=>new Promise(r=>release=r),()=>applied=true);
  live=false;release('late plaintext');assert.equal(await task,false);assert.equal(applied,false);
  assert.equal(await p.restoreDraft(()=>true,async()=>42,value=>assert.equal(value,42)),true);
  console.log('PASS 230.0.20 shared totals/search, all group preview categories, expression redaction and stale draft guard');
})().catch(e=>{console.error(e);process.exitCode=1;});
