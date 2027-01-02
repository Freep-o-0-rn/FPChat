'use strict';
/* Build 195: bounded, ephemeral ciphertext relay. It is not an account API.
 * No database writes, privileges, device IDs or plaintext chat data. */
const crypto = require('node:crypto');
const express = require('express');
const path = require('node:path');
const C = require('../public/domain-migration-contract195');
const E = require('../public/domain-migration-crypto195');
const TTL = 10 * 60 * 1000;
const RECEIPT_TTL = 48 * 60 * 60 * 1000;
const MAX_FLOWS = 128, MAX_RECEIPTS = 4096, MAX_RELAY_BYTES = 16 * 1024 * 1024;
const PREFIX = '/api/domain-migration';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const random = () => crypto.randomBytes(32).toString('base64url');
const digest = value => crypto.createHash('sha256').update(value).digest();
class MigrationError extends Error { constructor(code,status=400){super(code);this.status=status;} }
const refuse=(code,status)=>{throw new MigrationError(code,status);};
const validToken = token => typeof token === 'string' && TOKEN.test(token);
const matches = (token,hash) => validToken(token) && Buffer.isBuffer(hash) && crypto.timingSafeEqual(digest(token),hash);
function origin(value){
  const url=new URL(value);
  const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if(url.origin!==value || url.username || url.password ||
    !(url.protocol==='https:' || (loopback && url.protocol==='http:'))) throw new Error('INVALID_MIGRATION_ORIGIN');
  return url.origin;
}
function configuration(env=process.env){
  if(env.FPCHAT_MIGRATION_ENABLED!=='1')return null;
  const from=origin(env.FPCHAT_MIGRATION_FROM),to=origin(env.FPCHAT_MIGRATION_TO);
  if(from===to || new URL(from).host===new URL(to).host)throw new Error('IDENTICAL_MIGRATION_HOSTS');
  const campaign=String(env.FPCHAT_MIGRATION_ID||'');
  if(!/^[a-zA-Z0-9_-]{1,64}$/.test(campaign))throw new Error('INVALID_MIGRATION_ID');
  const raw=String(env.FPCHAT_MIGRATION_AT||'');
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/.test(raw))throw new Error('INVALID_MIGRATION_DATE');
  const deadline=Date.parse(raw);
  const rawEnd=String(env.FPCHAT_MIGRATION_END||'');
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/.test(rawEnd))throw new Error('INVALID_MIGRATION_END');
  const end=Date.parse(rawEnd);
  if(!Number.isFinite(deadline)||!Number.isFinite(end)||end<=deadline)throw new Error('INVALID_MIGRATION_DATE');
  return Object.freeze({campaign,from,to,deadline,end,automatic:env.FPCHAT_MIGRATION_AUTO==='1'});
}
function createRelay(config,{now=Date.now,ttl=TTL,receiptTtl=RECEIPT_TTL,maxFlows=MAX_FLOWS,maxReceipts=MAX_RECEIPTS,maxBytes=MAX_RELAY_BYTES}={}){
  if(!config)throw new Error('MIGRATION_DISABLED');
  const flows=new Map(),receipts=new Map();
  // Replaying the same start request after a lost HTTP response must not
  // allocate another flow. Derive the capabilities with a process-local key.
  const startKey=crypto.randomBytes(32);
  const startCapability=(kind,token)=>crypto.createHmac('sha256',startKey).update(kind+':'+token).digest('base64url');
  let relayBytes=0;
  function drop(id,flow){relayBytes-=flow.bytes||0;flows.delete(id);}
  function cleanup(){
    const current=now();
    for(const [id,flow] of flows)if(flow.expiresAt<=current)drop(id,flow);
    for(const [id,receipt] of receipts)if(receipt.expiresAt<=current)receipts.delete(id);
  }
  function find(id){
    cleanup();
    if(!validToken(id))refuse('INVALID_FLOW',400);
    const flow=flows.get(id);
    if(!flow)refuse('FLOW_EXPIRED',410);
    return flow;
  }
  function source(id,token){const f=find(id);if(!matches(token,f.sourceHash))refuse('DENIED',403);return f;}
  function destination(id,token){const f=find(id);if(!matches(token,f.destinationHash))refuse('DENIED',403);return f;}
  function binding(id){return {campaign:config.campaign,flow:id,from:config.from,to:config.to};}
  function start({requestToken}={}){
    cleanup();
    if(requestToken!==undefined&&!validToken(requestToken))refuse('INVALID_REQUEST',400);
    const flow=requestToken?startCapability('flow',requestToken):random();
    const sourceToken=requestToken?startCapability('source',requestToken):random();
    const prepareToken=requestToken?startCapability('prepare',requestToken):random();
    const existing=flows.get(flow);
    if(existing)return {flow,sourceToken,prepareToken,expiresAt:existing.expiresAt};
    if(receipts.has(flow))refuse('ALREADY_COMPLETED',409);
    if(now()>=config.end)refuse('CAMPAIGN_ENDED',410);
    if(flows.size>=maxFlows)refuse('RELAY_BUSY',429);
    const expiresAt=Math.min(now()+ttl,config.end);
    flows.set(flow,{sourceHash:digest(sourceToken),prepareHash:digest(prepareToken),expiresAt,stage:'created',bytes:0});
    return {flow,sourceToken,prepareToken,expiresAt};
  }
  function prepare({flow,prepareToken,destinationToken,publicKey}){
    const f=find(flow);
    if(!matches(prepareToken,f.prepareHash)||!validToken(destinationToken))refuse('DENIED',403);
    let key;
    try{key=E.publicKey(publicKey);}catch{refuse('INVALID_DESTINATION_KEY',400);}
    if(f.stage!=='created'){
      if(!matches(destinationToken,f.destinationHash)||JSON.stringify(f.publicKey)!==JSON.stringify(key))refuse('DESTINATION_ALREADY_BOUND',409);
      return {ok:true};
    }
    f.destinationHash=digest(destinationToken);f.publicKey=key;f.stage='prepared';
    return {ok:true};
  }
  function recipient({flow,sourceToken}){
    const f=source(flow,sourceToken);
    if(f.stage!=='prepared'&&f.stage!=='uploaded')refuse('DESTINATION_NOT_READY',409);
    return {publicKey:f.publicKey,binding:binding(flow)};
  }
  function upload({flow,sourceToken,envelope}){
    const f=source(flow,sourceToken);
    if(f.stage!=='prepared'&&f.stage!=='uploaded')refuse('DESTINATION_NOT_READY',409);
    try{E.validateEnvelope(envelope);}catch{refuse('INVALID_ENVELOPE',400);}
    const serialized=JSON.stringify(envelope),size=Buffer.byteLength(serialized);
    if(f.stage==='uploaded'){
      if(f.serialized!==serialized)refuse('ALREADY_UPLOADED',409);
      return {ok:true};
    }
    if(relayBytes+size>maxBytes)refuse('RELAY_BUSY',429);
    f.serialized=serialized;f.bytes=size;relayBytes+=size;f.stage='uploaded';
    return {ok:true};
  }
  function download({flow,destinationToken}){
    const f=destination(flow,destinationToken);
    if(f.stage!=='uploaded')refuse('SOURCE_NOT_READY',409);
    return {envelope:JSON.parse(f.serialized),binding:binding(flow)};
  }
  function complete({flow,destinationToken}){
    cleanup();
    const previous=receipts.get(flow);
    if(previous){
      if(!matches(destinationToken,previous.destinationHash))refuse('DENIED',403);
      return {ok:true};
    }
    const f=destination(flow,destinationToken);
    if(f.stage!=='uploaded')refuse('SOURCE_NOT_READY',409);
    if(receipts.size>=maxReceipts)refuse('RELAY_BUSY',429);
    receipts.set(flow,{sourceHash:f.sourceHash,destinationHash:f.destinationHash,expiresAt:now()+receiptTtl});
    drop(flow,f);
    return {ok:true};
  }
  function status({flow,sourceToken}){
    cleanup();
    const receipt=receipts.get(flow);
    if(receipt){
      if(!matches(sourceToken,receipt.sourceHash))refuse('DENIED',403);
      return {stage:'completed'};
    }
    return {stage:source(flow,sourceToken).stage};
  }
  function abort({flow,sourceToken}){
    const f=source(flow,sourceToken);
    drop(flow,f);
    return {ok:true};
  }
  return Object.freeze({start,prepare,recipient,upload,download,complete,status,abort,cleanup,
    stats:()=>({flows:flows.size,receipts:receipts.size,relayBytes})});
}
function installDomainMigration195(app,config,{publicDir=path.join(__dirname,'../public'),now=Date.now}={}){
  if(!config){
    app.get(PREFIX+'/config',(req,res)=>res.set('Cache-Control','no-store').json({enabled:false}));
    app.get(['/domain-migration','/domain-migration195.html'],(req,res)=>res.sendStatus(404));
    return null;
  }
  const relay=createRelay(config,{now});
  const timer=setInterval(relay.cleanup,60*1000);timer.unref?.();
  const hostRole=req=>{
    const host=String(req.headers.host||'').toLowerCase();
    if(host===new URL(config.from).host)return 'from';
    if(host===new URL(config.to).host)return 'to';
    return null;
  };
  const noStore=(req,res,next)=>{
    res.set({'Cache-Control':'no-store, private','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
    next();
  };
  // Associate only the configured destination with the original app.
  // Keep the manifest ID and start URL on their respective origins.
  let manifest;
  app.get('/manifest.webmanifest',noStore,(req,res,next)=>{
    if(hostRole(req)!=='from'||now()>=config.end)return next();
    manifest??=JSON.parse(require('node:fs').readFileSync(path.join(publicDir,'manifest.webmanifest'),'utf8'));
    res.type('application/manifest+json').send(JSON.stringify({...manifest,
      scope_extensions:[{type:'origin',origin:config.to}]}));
  });
  app.get('/.well-known/web-app-origin-association',noStore,(req,res)=>{
    if(hostRole(req)!=='to'||now()>=config.end)return res.sendStatus(404);
    res.json({[config.from+'/']:{scope:'/'}});
  });
  app.get(PREFIX+'/config',noStore,(req,res)=>{
    const role=hostRole(req);
    if(!role)return res.status(404).json({enabled:false});
    res.json({...config,enabled:now()<config.end,role,serverNow:now(),schema:C.SCHEMA});
  });
  // The transfer document is isolated from the primary app and third-party
  // scripts. Static JS is code only, never dynamically assembled with secrets.
  app.get(['/domain-migration','/domain-migration195.html'],noStore,(req,res)=>{
    if(!hostRole(req))return res.sendStatus(404);
    res.set('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    return res.sendFile(path.join(publicDir,'domain-migration195.html'),{cacheControl:false});
  });
  const routes={
    start:['from',body=>relay.start(body)],recipient:['from',body=>relay.recipient(body)],
    upload:['from',body=>relay.upload(body)],status:['from',body=>relay.status(body)],
    abort:['from',body=>relay.abort(body)],prepare:['to',body=>relay.prepare(body)],
    download:['to',body=>relay.download(body)],complete:['to',body=>relay.complete(body)]
  };
  for(const [name,[role,handler]] of Object.entries(routes)){
    app.post(PREFIX+'/'+name,noStore,(req,res,next)=>{
      if(hostRole(req)!==role||req.headers.origin!==config[role])return res.status(403).json({error:'DENIED'});
      if(!req.is('application/json'))return res.status(415).json({error:'JSON_REQUIRED'});
      next();
    },express.json({limit:name==='upload'?'800kb':'16kb'}),(req,res)=>{
      try{
        if(!req.body||typeof req.body!=='object'||Array.isArray(req.body))refuse('INVALID_REQUEST',400);
        return res.json(handler(req.body));
      }catch(error){
        return res.status(error instanceof MigrationError?error.status:500).json({error:error instanceof MigrationError?error.message:'MIGRATION_FAILED'});
      }
    });
  }
  app.use(PREFIX,(error,req,res,next)=>{
    // Do not return parser errors that might contain request contents.
    res.status(error.type==='entity.too.large'?413:400).json({error:'INVALID_REQUEST'});
  });
  return Object.freeze({config,close:()=>clearInterval(timer),relay});
}
function installGuestCheck(app,db){
  let query;
  app.post('/api/profile/unused-guest',(req,res)=>{
    res.set('Cache-Control','no-store, private');
    try{
      const source=origin(req.headers.origin);
      if(new URL(source).host!==String(req.headers.host||'').toLowerCase())throw Error();
    }catch{return res.sendStatus(403);}
    const id=req.body?.deviceId;
    if(!req.is('application/json')||typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return res.sendStatus(400);
    try{
      // Prepared lazily after the normal startup installers create their tables.
      query??=db.prepare(`SELECT
        EXISTS(SELECT 1 FROM user_profiles WHERE device_id=@id) OR
        EXISTS(SELECT 1 FROM user_identities WHERE device_id=@id
          AND (display_name<>@guest OR (@registration=0 AND created_at<>updated_at))) OR
        EXISTS(SELECT 1 FROM user_privacy_settings WHERE device_id=@id) OR
        EXISTS(SELECT 1 FROM participants WHERE device_id=@id) OR
        EXISTS(SELECT 1 FROM recovery WHERE device_id=@id) OR
        EXISTS(SELECT 1 FROM drafts WHERE device_id=@id) OR
        EXISTS(SELECT 1 FROM chat_view_state WHERE device_id=@id) OR
        EXISTS(SELECT 1 FROM push_subscriptions WHERE device_id=@id) OR
        (@registration=0 AND (EXISTS(SELECT 1 FROM device_push_subscriptions WHERE device_id=@id) OR
          EXISTS(SELECT 1 FROM push_retired_origins195 WHERE device_id=@id))) OR
        EXISTS(SELECT 1 FROM chat_requests WHERE sender_device_id=@id OR target_device_id=@id) OR
        EXISTS(SELECT 1 FROM chat_request_blocks WHERE blocker_device_id=@id OR blocked_device_id=@id) OR
        EXISTS(SELECT 1 FROM chat_request_pair_resets WHERE sender_device_id=@id OR target_device_id=@id) OR
        EXISTS(SELECT 1 FROM system_events WHERE device_id=@id) OR
        EXISTS(SELECT 1 FROM invites WHERE used_by_device_id=@id) AS used`);
      // An initial visit to Profile in 195.5 synced even the generated name.
      const guest=typeof req.body.guest==='string' && /^Гость-[0-9]{5}$/.test(req.body.guest)
        ?req.body.guest:'';
      const used=query.get({id,guest,registration:req.body.registration===true?1:0}).used!==0;
      const hasGroupTables=!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='group_members230'").get();
      const groupState=hasGroupTables&&!!db.prepare('SELECT 1 FROM group_members230 WHERE principal=? UNION SELECT 1 FROM group_requests230 WHERE principal=? UNION SELECT 1 FROM group_identities230 WHERE principal=?').get(id,id,id);
      return res.json({unused:!used&&!groupState});
    }catch{return res.status(503).json({error:'GUEST_CHECK_FAILED'});}
  });
}
module.exports={configuration,createRelay,installDomainMigration195,installGuestCheck};
