'use strict';
// Build 194: shared pure location contract; no I/O, geolocation or transport ownership.
(function(root,factory){
  const contract=factory();
  if(typeof module==='object'&&module.exports)module.exports=contract;
  else root.FPLocationContract194=contract;
})(typeof globalThis==='object'?globalThis:this,function locationContract194(){
  const MIN_DURATION=1,MAX_DURATION=1440;
  function fail(code,status=400){throw Object.assign(new Error(code),{code,status});}
  function duration(minutes){if(!Number.isSafeInteger(minutes)||minutes<MIN_DURATION||minutes>MAX_DURATION)fail('LOCATION_DURATION_INVALID');return minutes;}
  function position(value){
    const {latitude,longitude,accuracy}=value||{};
    if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180||!Number.isFinite(accuracy)||accuracy<0)fail('LOCATION_POSITION_INVALID');
    return {latitude,longitude,accuracy};
  }
  function encryptedPoint(value){
    const {iv,ciphertext}=value||{};
    const base64=/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
    if(typeof iv!=='string'||iv.length!==16||!base64.test(iv)||typeof ciphertext!=='string'||ciphertext.length<24||ciphertext.length>4096||!base64.test(ciphertext))fail('LOCATION_ENVELOPE_INVALID');
    return {iv,ciphertext};
  }
  function timestamp(now){if(!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-MAX_DURATION*60000)fail('LOCATION_TIME_INVALID');return now;}
  function create({type,minutes,authorId,point},now,{readPoint=encryptedPoint,validAuthor=id=>Number.isSafeInteger(id)&&id>0}={}){
    timestamp(now);
    if(!validAuthor(authorId))fail('LOCATION_AUTHOR_INVALID');
    if(type!=='location'&&type!=='live_location')fail('LOCATION_TYPE_INVALID');
    if(type==='location'&&minutes!=null)fail('LOCATION_DURATION_INVALID');
    return {type,authorId,point:readPoint(point),revision:0,startedAt:now,updatedAt:now,expiresAt:type==='live_location'?now+duration(minutes)*60000:null,stoppedAt:null};
  }
  function status(session,now){
    timestamp(now);
    if(session.type==='location')return 'static';
    if(session.stoppedAt!==null)return 'stopped';
    return now>=session.expiresAt?'expired':'active';
  }
  function mutate(session,operation,actorId,now,readPoint=encryptedPoint){
    timestamp(now);
    if(actorId!==session.authorId)fail('LOCATION_FORBIDDEN',403);
    if(session.type!=='live_location')fail('LOCATION_STATIC',409);
    if(!operation||!['update','stop','extend'].includes(operation.op))fail('LOCATION_OPERATION_INVALID');
    if(operation.op==='stop'&&status(session,now)!=='active')return session;
    if(status(session,now)!=='active')fail('LOCATION_INACTIVE',409);
    if(!Number.isSafeInteger(operation.revision)||operation.revision!==session.revision)fail('LOCATION_REVISION_CONFLICT',409);
    if(now<session.updatedAt)fail('LOCATION_TIME_INVALID',409);
    const next={...session,revision:session.revision+1};
    if(operation.op==='stop')return {...next,stoppedAt:now};
    if(operation.op==='extend'){
      const expiresAt=now+duration(operation.minutes)*60000;
      if(expiresAt<=session.expiresAt)fail('LOCATION_EXTENSION_INVALID');
      return {...next,expiresAt};
    }
    const point=readPoint(operation.point);
    if(point.iv===session.point.iv)fail('LOCATION_IV_REUSE',409);
    return {...next,point,updatedAt:now};
  }
  return Object.freeze({MIN_DURATION,MAX_DURATION,duration,position,encryptedPoint,create,status,mutate});
});
