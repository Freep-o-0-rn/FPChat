'use strict';
const staff=['accounts.read','audit.check'];
const management=[...staff,'support.assist','block.temporary','block.permanent','sessions.revoke',
  'announcements.send','accounts.roles.read','accounts.roles.write'];
// Not a permission to read messages. Guest/service identities never inherit a role.
const roles=Object.freeze({
  user:{label:'Пользователь',level:0,permissions:[]},
  support:{label:'Поддержка',level:1,permissions:[...staff,'support.assist']},
  moderator:{label:'Модератор',level:1,permissions:[...staff,'block.temporary']},
  admin:{label:'Администратор',level:2,permissions:management},
  owner:{label:'Владелец',level:3,permissions:[...management,'admins.assign','server.manage']}
});
function deny(code){throw Object.assign(Error(code),{code,status:403});}
function installRoles(db,audit){
  db.exec(`
    CREATE TABLE IF NOT EXISTS account_roles200(
      account TEXT PRIMARY KEY REFERENCES accounts200(id) ON DELETE CASCADE, role TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS account_blocks200(
      account TEXT PRIMARY KEY REFERENCES accounts200(id) ON DELETE CASCADE, until INTEGER NOT NULL);
  `);
  const one=db.prepare('SELECT role FROM account_roles200 WHERE account=?');
  function get(id){
    const key=one.get(id)?.role||'user';
    const role=Object.hasOwn(roles,key)?key:'user';
    return {role,...roles[role]};
  }
  const allowed=(id,permission)=>get(id).permissions.includes(permission);
  const blocked=db.prepare('SELECT until FROM account_blocks200 WHERE account=? AND until>?');
  const until=id=>blocked.get(id,Date.now())?.until||0;
  function target(login){
    const a=db.prepare('SELECT id,login,created FROM accounts200 WHERE login=?').get(login);
    if(!a)throw Object.assign(Error('ACCOUNT_NOT_FOUND'),{code:'ACCOUNT_NOT_FOUND',status:404});
    return {...a,...get(a.id),blockedUntil:until(a.id)};
  }
  function requireLower(actor,t){
    if(actor===t.id)deny('SELF_ROLE');
    if(get(actor).level<=get(t.id).level)deny('FORBIDDEN');
  }
  const options=actor=>Object.entries(roles).filter(([,r])=>r.level<get(actor).level)
    .map(([key,v])=>({key,label:v.label}));
  const set=db.transaction((actor,login,role,expected)=>{
    if(!Object.hasOwn(roles,role))deny('INVALID_ROLE');
    const t=target(login);
    if(actor!=='server'){
      if(!allowed(actor,'accounts.roles.write')||!options(actor).some(r=>r.key===role))deny('FORBIDDEN');
      requireLower(actor,t);
      if(t.role!==expected)deny('ROLE_CHANGED');
    }
    if(t.role===role)return t;
    if(['admin','owner'].includes(t.role)&&db.prepare('SELECT COUNT(*) n FROM account_roles200 WHERE role=?').get(t.role).n<=1)
      deny(t.role==='owner'?'LAST_OWNER':'LAST_ADMIN');
    db.prepare('INSERT INTO account_roles200 VALUES(?,?) ON CONFLICT(account) DO UPDATE SET role=excluded.role').run(t.id,role);
    audit.log('roles/write',actor,t.id,true,{previous:t.role,assigned:role});
    return target(login);
  });
  return {get,allowed,target,requireLower,until,options,assign:(...args)=>set.immediate(...args)};
}
module.exports={installRoles};
