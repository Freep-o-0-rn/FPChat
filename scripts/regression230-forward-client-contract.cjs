'use strict';
// Exercise the actual reusable forwarding transformation with test doubles for
// the encrypted transport and DOM. Not an end-to-end browser or cryptography test.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../public/forward214.js'),'utf8');
const uuid=require('node:crypto').randomUUID;
const fixtures=new Map(),sent=[],calls=[];
const roomKey={fixture:true},point={latitude:12.34,longitude:56.78,accuracy:10};
const encrypt=async text=>({iv:'fixture-iv',ciphertext:text});
const field=(text,epoch=1)=>({epoch,token:uuid(),iv:'fixture-iv',ciphertext:text});
const roomMessage=(type,id=1)=>({id,type,iv:'fixture-iv',ciphertext:'Title',media:[],sender_name:'Original'});
const list={mode:'shared',items:[{...field('first'),id:'old',checked:true,completedBy:{id:'private',name:'Private name'}}]};
const local={getItem:key=>key==='fpchat:device-id'?'actor':null,setItem(){},removeItem(){}};
const preview={parse:()=>null,isGIFMedia:()=>false};
const K={
  context:()=>({a:{principal:'actor'}}),fetchKeys:async()=>{},
  call:async(route,b)=>{
    calls.push([route,b.id]);
    const f=fixtures.get('group230:'+b.id);
    if(route==='thread/message')return {message:f.message,username:'publicuser'};
    if(route==='thread/mention-candidates')return {people:[{id:'m',username:'publicuser'}]};
    if(route==='checklist/get')return {checklist:f.checklist};
    if(route==='location/get')return {location:f.location};
    if(route==='attachment/get')return {sealed:'fixture'};
    throw Error(route);
  },
  downloadAttachment:async()=>'fixture',
  openMessage:async(_id,m)=>m.plain,
  openField:async(_id,kind,f)=>kind==='location'?JSON.parse(f.ciphertext):f.ciphertext,
  openFile:async()=>new Uint8Array([1,2,3]),
};
const FPGroups230={forwardTo:async(id,job,content)=>sent.push({id,job,content})};
const window={FPMediaPolicy230:require('../public/media-policy230'),FPGroupCrypto230:K,FPGroups230,FPSendManager177:{dispatch:fn=>fn()},FPMessagePreview225:preview,addEventListener(){}};
const sandbox={window,FPGroups230,FPMessagePreview225:preview,localStorage:local,document:{readyState:'loading',addEventListener(){}},
  MutationObserver:class{},crypto:{randomUUID:uuid},DOMException,Blob,File,AbortController,setTimeout,
  STORAGE:{get:()=>({deviceId:'actor'}),roomState:id=>id},getRoomKey:async()=>roomKey,encryptText:encrypt,decryptText:async(_iv,text)=>text,
  readEncryptedMedia174:async()=>new Blob([new Uint8Array([1,2,3])]),
  fetch:async url=>{
    const u=new URL(url,'https://fixture.invalid'),id=u.pathname.split('/')[3],f=fixtures.get(id);
    calls.push([u.pathname,id]);
    const result=u.pathname.endsWith('/checklist')?{checklist:f.checklist}:u.pathname.endsWith('/location')?{location:f.location}:
      u.pathname.endsWith('/voice-meta')?{meta:field(JSON.stringify({waveform:[0.1,0.2]}))}: {message:f.message,username:f.username,canForward215:true};
    return {ok:true,json:async()=>({ok:true,...result})};
  }};
vm.runInNewContext(source.replace('function notify(message){','function notify(message){return;').replace('function updateDock(){','function updateDock(){return;').replace('window.FPForward214=Object.freeze','window.testForward={sourceSnapshot,originDescriptor,toGroup,prepare,run,setDraft(d){draft=d;scope=identity();}};window.FPForward214=Object.freeze'),sandbox);
const {sourceSnapshot,originDescriptor,toGroup,prepare,run,setDraft}=window.testForward;
const signal=new AbortController().signal;
const json=v=>JSON.parse(JSON.stringify(v));
function groupMessage(type,plain,extra={}){return {id:1,kind:type==='live_location'?'location':type,epoch:1,author:{id:'m',name:'Original'},canForward:true,forwarded:null,attachments:[],structured:['checklist','live_location','location'].includes(type)?{type}:null,plain,...extra};}
(async()=>{
  fixtures.set('direct',{message:roomMessage('checklist'),checklist:list,username:'publicuser'});
  fixtures.set('private',{message:roomMessage('live_location'),location:{point:field(JSON.stringify(point)),type:'live_location',expiresAt:1000}});
  fixtures.set('group230:g',{message:groupMessage('checklist',{text:'Title',files:[]}),checklist:list});
  for(const id of ['direct','group230:g']){
    const d={source:id,ids:[1],hidden:false};setDraft(d);
    const j={sourceId:1,id:uuid(),target:'direct-target'};
    const snapshot=await sourceSnapshot(d,j,signal);
    assert.equal(snapshot.structured.kind,'checklist');assert.equal(snapshot.structured.items[0].checked,true);
    assert.notEqual(snapshot.structured.items[0].id,'old');assert.equal(snapshot.structured.items[0].completedBy,undefined);
    assert.equal(snapshot.descriptor.username,'publicuser');
    const result=await prepare(d,j,signal);assert.equal(result.path,'/checklists');assert.equal(result.body.items[0].ciphertext,'first');
    assert.equal(result.body.items[0].completedBy,undefined);assert.equal(result.body.items[0].checked,true);
    j.target='group230:target';await toGroup(d,j,signal);
    const content=sent.at(-1).content;assert.equal(content.kind,'checklist');assert.equal(content.structured.items[0].text,'first');
    assert.equal(content.forwardMeta.author,'Original');
  }
  fixtures.set('group230:g',{message:groupMessage('live_location',{text:'Title',files:[]}),location:{point:field(JSON.stringify(point)),type:'live_location'}});
  for(const source of ['private','group230:g']){
    const d={source,ids:[1],hidden:false};setDraft(d);const j={sourceId:1,id:uuid(),target:'direct-target'};
    const result=await prepare(d,j,signal);assert.equal(result.path,'/locations');assert.equal(result.body.type,'location');
    assert.deepEqual(JSON.parse(result.body.point.ciphertext),point);assert.equal(result.body.minutes,undefined);
    j.target='group230:target';await toGroup(d,j,signal);assert.deepEqual(json(sent.at(-1).content.structured.point),point);
  }
  // Mixed media remains one job with individually classified encrypted attachments.
  fixtures.set('group230:g',{message:groupMessage('mixed',{text:'Mixed',files:[
    {id:'p',token:'p',type:'image/png',name:'photo.png',size:3,width:46,height:32},
    {id:'video',token:'video',type:'video/mp4',name:'video.mp4',size:3,width:640,height:360,duration:12},
    {id:'v',token:'v',type:'audio/webm',name:'voice.webm',size:3,duration:7,waveform:[0.2,0.4]},
    {id:'f',token:'f',type:'application/pdf',name:'report.pdf',size:3}
  ]},{attachments:[{id:'p',kind:'photo_video'},{id:'video',kind:'photo_video'},{id:'v',kind:'voice'},{id:'f',kind:'files'}]})});
  const d={source:'group230:g',ids:[1],hidden:false};setDraft(d);
  const j={sourceId:1,id:uuid(),target:'group230:target'};
  await toGroup(d,j,signal);const mixed=sent.at(-1).content;assert.equal(mixed.kind,'mixed');
  assert.deepEqual(json(mixed.items.map(x=>x.kind)),['photo_video','photo_video','voice','files']);assert.equal(mixed.items[0].width,46);assert.equal(mixed.items[1].width,640);assert.equal(mixed.items[1].file.type,'video/mp4');assert.equal(mixed.items[2].duration,7);
  assert.deepEqual(json(mixed.items[2].waveform),[0.2,0.4]);assert.equal(mixed.items[3].file.name,'report.pdf');
  assert.deepEqual(json(mixed.forwardMeta.source),{groupId:'g',messageId:1});
  // Previously hidden author remains hidden, even if a relay switches visibility on.
  const prior={v:1,hidden:true};assert.deepEqual(json(await originDescriptor('group230:g',{message:{...roomMessage('text'),forwardMeta:prior}},null,false)),prior);
  const origin={v:1,author:'Original',username:'publicuser',source:{groupId:'original',messageId:100}};
  assert.deepEqual(json(await originDescriptor('direct',{message:{...roomMessage('text'),forward_iv214:'fixture-iv',forward_ciphertext214:JSON.stringify(origin)}},roomKey,false)),origin);
  assert.deepEqual(json(await originDescriptor('direct',{message:roomMessage('text')},roomKey,true)),prior);
  fixtures.get('group230:g').message.plain.files[0].size=11*1024*1024;
  const before=sent.length;await assert.rejects(toGroup(d,j,signal),/GROUP_ATTACHMENT_LIMIT/);assert.equal(sent.length,before);
  console.log('PASS 230.0.17 shared checklist/location snapshots, preserved author and original, mixed media metadata, size preflight');
  // The actual job runner continues other recipients after one target fails,
  // and a second run only delivers the unacknowledged job.
  fixtures.set('direct',{message:roomMessage('text'),username:'publicuser'});
  let fail=true;const deliveries=[];
  FPGroups230.forwardTo=async(id,job)=>{if(id==='first'&&fail)throw Error('GROUP_FORBIDDEN');deliveries.push([id,job.id]);};
  const batch={source:'direct',ids:[1],hidden:false,targets:['group230:first','group230:second'],jobs:[
    {target:'group230:first',sourceId:1,id:uuid(),done:false},{target:'group230:second',sourceId:1,id:uuid(),done:false}],status:'paused'};
  setDraft(batch);await run(batch);
  assert.equal(batch.status,'paused');assert.equal(batch.jobs[0].done,false);assert.equal(batch.jobs[0].error,'GROUP_FORBIDDEN');assert.equal(batch.jobs[1].done,true);
  fail=false;await run(batch);assert(batch.jobs.every(j=>j.done));
  assert.deepEqual(deliveries.map(x=>x[0]),['second','first']);assert.equal(deliveries[1][1],batch.jobs[0].id);
  console.log('PASS 230.0.17 partial recipient failure, retry only unfinished job and stable ID');

})().catch(err=>{console.error(err);process.exitCode=1;});
