'use strict';
// Origin retirement is deliberately separate from ephemeral migration tickets.
// It acts only on successful target subscriptions; no global unsubscribe,
// and legacy clients from the retired Host cannot replace a new subscription.
function createPushOriginGuard195(db,config){
  db.exec(`CREATE TABLE IF NOT EXISTS push_retired_origins195 (
    device_id TEXT NOT NULL, host TEXT NOT NULL, campaign TEXT NOT NULL,
    PRIMARY KEY(device_id,host)
  )`);
  const find=db.prepare('SELECT 1 FROM push_retired_origins195 WHERE device_id=? AND host=?');
  const retire=db.prepare('INSERT OR REPLACE INTO push_retired_origins195(device_id,host,campaign) VALUES (?,?,?)');
  const restore=db.prepare('DELETE FROM push_retired_origins195 WHERE device_id=? AND host=?');
  const from=config?new URL(config.from).host:null,to=config?new URL(config.to).host:null;
  const host=req=>String(req.headers.host||'').toLowerCase();
  const id=req=>req.path.startsWith('/device/')?String(req.body?.deviceId||'').trim():String(req.body?.deviceId||'').slice(0,64);
  function middleware(req,res,next){
    if(req.method!=='POST')return next();
    const device=id(req), current=host(req);
    if(!device)return next(); // Existing API validates required IDs.
    const isTarget=to&&current===to;
    const expected=from&&current===from?config.from:isTarget?config.to:null;
    if(expected&&req.headers.origin&&req.headers.origin!==expected)return res.status(403).json({ok:false,error:'ORIGIN_MISMATCH'});
    // A later explicit campaign may migrate back to a previously retired host.
    if(find.get(device,current)&&!(isTarget&&req.headers.origin===config.to&&['/subscribe','/device/subscribe'].includes(req.path)))
      return res.status(409).json({ok:false,error:'PUSH_ORIGIN_RETIRED'});
    next();
  }
  function registered(req,device){
    if(!config||host(req)!==to||req.headers.origin!==config.to)return;
    // Operations are synchronous on the same SQLite connection.
    restore.run(device,to);
    retire.run(device,from,config.campaign);
  }
  return Object.freeze({middleware,registered});
}
module.exports={createPushOriginGuard195};
