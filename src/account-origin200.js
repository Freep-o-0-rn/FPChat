'use strict';
// Account cookies, WebAuthn and WebSocket must share one server-defined origin.
// A leftover invite URL from the 195 migration must not pin login to the old host.
const MAIN='https://fpchat.ru';
const OLD='https://chat.freep0rndeveloper.website';
const local=/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/;
const loopback=new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);

function accountOrigin(env,migration){
  const explicit=env.FPCHAT_ACCOUNT_ORIGIN?.trim();
  if(explicit)return explicit;
  const base=env.PUBLIC_BASE_URL?.trim();
  if(!base)return migration?.to||MAIN;
  let url;
  try{url=new URL(base);}catch{return '';}
  if(url.username||url.password||!['http:','https:'].includes(url.protocol))return '';
  if(migration&&url.origin===migration.from)return migration.to;
  if(url.origin===OLD||url.origin==='http://fpchat.ru'||local.test(url.host))return MAIN;
  return url.origin;
}

function accountSites(origin){
  let target;
  try{
    const u=new URL(origin);
    if(u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash)target=u;
  }catch{}
  const matches=host=>Boolean(target&&(host===target.host||(!target.port&&host===target.host+':443')));
  function site(req){
    const host=(req.headers.host||'').toLowerCase();
    if(matches(host))return target.origin;
    if(!local.test(host)||!loopback.has(req.socket?.remoteAddress))return '';
    const proto=req.headers['x-forwarded-proto'];
    const forwarded=req.headers['x-forwarded-host'];
    if(proto||forwarded){
      // A local reverse proxy may discard Host. Forwarding can only confirm
      // the configured HTTPS authority, never add one or pick the RP ID.
      return proto==='https'&&matches(forwarded?.toLowerCase())?target.origin:'';
    }
    return 'http://'+host;
  }
  function problem(req){
    const base=site(req);
    const source=req.headers.origin;
    if(!base&&!target)return 'CONFIG';
    if(!base||(base.startsWith('http://')&&source===target?.origin)){
      return local.test((req.headers.host||'').toLowerCase())?'PROXY':'HOST';
    }
    if(!source||source==='null')return 'MISSING';
    if(source!==base)return 'MISMATCH';
    const context=req.headers['sec-fetch-site'];
    return context&&context!=='same-origin'?'FETCH_SITE':null;
  }
  return {site,problem,sameSite:req=>problem(req)===null};
}
module.exports={accountOrigin,accountSites};
