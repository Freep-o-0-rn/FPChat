'use strict';
// Groups have their own authenticated membership and epoch-based data plane.
// Legacy rooms and their encryption are intentionally unchanged.
const crypto=require('node:crypto');
const {createSystemEventStore}=require('./system-events-server');
const TYPES=['open','closed','private'];
const HISTORY=['visible','hidden'];
const ADMIN_RIGHTS=['info','settings','invite','approve','remove','ban','restrict','links','pin','delete_messages','roles','audit','anonymous'];
const MEMBER_RIGHTS=['text','photo_video','files','voice','gif_sticker','location','checklist','invite','pin','info'];
const DEFAULT_RIGHTS=MEMBER_RIGHTS.slice(0,7);
const SLOW=[0,10,30,60,300,900,3600];
const LIMIT=100, DAY=86400000, AUDIT_AGE=2*DAY, INVITE_AGE=7*DAY;
const uuid=()=>crypto.randomUUID(), token=()=>crypto.randomBytes(32).toString('base64url');
const validID=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
const validToken=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
const normalize=s=>s.normalize('NFKC').toLocaleLowerCase('ru-RU');
const arr=s=>JSON.parse(s);
const json=JSON.stringify;

function ensureGroups230(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS groups230(
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL, search_title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL CHECK(kind IN ('open','closed','private')),
      history TEXT NOT NULL CHECK(history IN ('visible','hidden')),
      requests INTEGER NOT NULL CHECK(requests IN (0,1)),
      rights TEXT NOT NULL, slow_seconds INTEGER NOT NULL DEFAULT 0 CHECK(slow_seconds IN (0,10,30,60,300,900,3600)),
      state TEXT NOT NULL DEFAULT 'active' CHECK(state IN ('active','deleted')),
      revision INTEGER NOT NULL DEFAULT 1, membership_revision INTEGER NOT NULL DEFAULT 1,
      created INTEGER NOT NULL, updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS groups230_search ON groups230(state,kind,search_title,id);
    CREATE TABLE IF NOT EXISTS group_avatars230(
      group_id TEXT PRIMARY KEY REFERENCES groups230(id), jpeg TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS group_members230(
      id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES groups230(id),
      principal TEXT NOT NULL, guest INTEGER NOT NULL CHECK(guest IN (0,1)),
      role TEXT NOT NULL CHECK(role IN ('owner','admin','member')),
      rights TEXT NOT NULL DEFAULT '[]', anonymous INTEGER NOT NULL DEFAULT 0 CHECK(anonymous IN (0,1)),
      active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
      joined INTEGER NOT NULL, joined_revision INTEGER NOT NULL, history_floor INTEGER NOT NULL,
      denied TEXT NOT NULL DEFAULT '[]', restricted_until INTEGER,
      UNIQUE(group_id,principal),
      CHECK(role='member' OR guest=0), CHECK(role!='owner' OR active=1),
      CHECK(anonymous=0 OR role!='member')
    );
    CREATE UNIQUE INDEX IF NOT EXISTS group_owner230 ON group_members230(group_id) WHERE role='owner';
    CREATE INDEX IF NOT EXISTS group_members230_active ON group_members230(group_id,active);
    CREATE INDEX IF NOT EXISTS group_members230_person ON group_members230(principal,active);
    CREATE TRIGGER IF NOT EXISTS group_capacity_insert230 BEFORE INSERT ON group_members230
      WHEN NEW.active=1 AND (SELECT count(*) FROM group_members230 WHERE group_id=NEW.group_id AND active=1)>=100
      BEGIN SELECT RAISE(ABORT,'GROUP_FULL'); END;
    CREATE TRIGGER IF NOT EXISTS group_capacity_update230 BEFORE UPDATE OF active,group_id ON group_members230
      WHEN NEW.active=1 AND (OLD.active=0 OR OLD.group_id!=NEW.group_id)
        AND (SELECT count(*) FROM group_members230 WHERE group_id=NEW.group_id AND active=1)>=100
      BEGIN SELECT RAISE(ABORT,'GROUP_FULL'); END;
    CREATE TABLE IF NOT EXISTS group_bans230(
      group_id TEXT NOT NULL REFERENCES groups230(id), principal TEXT NOT NULL,
      member_id TEXT NOT NULL REFERENCES group_members230(id), created INTEGER NOT NULL, until_at INTEGER,
      PRIMARY KEY(group_id,principal)
    );
    CREATE TABLE IF NOT EXISTS group_links230(
      id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES groups230(id),
      code TEXT NOT NULL UNIQUE, label TEXT NOT NULL, main INTEGER NOT NULL CHECK(main IN (0,1)),
      approval INTEGER NOT NULL CHECK(approval IN (0,1)), expires INTEGER, max_uses INTEGER,
      uses INTEGER NOT NULL DEFAULT 0 CHECK(uses>=0), revoked INTEGER NOT NULL DEFAULT 0 CHECK(revoked IN (0,1)),
      created INTEGER NOT NULL, creator TEXT NOT NULL,
      CHECK(max_uses IS NULL OR (max_uses>0 AND uses<=max_uses))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS group_main_link230 ON group_links230(group_id) WHERE main=1 AND revoked=0;
    CREATE INDEX IF NOT EXISTS group_links230_group ON group_links230(group_id,revoked);
    CREATE TABLE IF NOT EXISTS group_requests230(
      id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES groups230(id), principal TEXT NOT NULL,
      guest INTEGER NOT NULL CHECK(guest IN (0,1)), link_id TEXT REFERENCES group_links230(id),
      status TEXT NOT NULL CHECK(status IN ('pending','accepted','rejected','withdrawn','cancelled')),
      created INTEGER NOT NULL, decided INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS group_pending_request230 ON group_requests230(group_id,principal) WHERE status='pending';
    CREATE INDEX IF NOT EXISTS group_requests230_group ON group_requests230(group_id,status,created);
    CREATE TABLE IF NOT EXISTS group_invites230(
      id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES groups230(id), target TEXT NOT NULL,
      inviter TEXT NOT NULL REFERENCES group_members230(id),
      status TEXT NOT NULL CHECK(status IN ('pending','accepted','rejected','cancelled','expired')),
      created INTEGER NOT NULL, expires INTEGER NOT NULL, decided INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS group_pending_invite230 ON group_invites230(group_id,target) WHERE status='pending';
    CREATE INDEX IF NOT EXISTS group_invites230_target ON group_invites230(target,status);
    CREATE INDEX IF NOT EXISTS group_invites230_target_time ON group_invites230(target,created);
    CREATE TABLE IF NOT EXISTS group_audit230(
      id INTEGER PRIMARY KEY AUTOINCREMENT, group_id TEXT NOT NULL REFERENCES groups230(id),
      actor TEXT REFERENCES group_members230(id), action TEXT NOT NULL, subject TEXT,
      detail TEXT, created INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS group_audit230_read ON group_audit230(group_id,created DESC,id DESC);
    CREATE INDEX IF NOT EXISTS group_audit230_expiry ON group_audit230(created);
  `);
}
function installGroups230({db,roomQueries=null,contacts201=null,post,current,owns,check,confirm,ownerDevices,userBlocks,sockets=new Map(),limit=null,notifyGroupMessage=null,enabled=false,clock=Date.now}){
  post('groups230/capabilities',()=>({enabled:!!enabled,messaging:!!enabled,phase:enabled?2:1,maxMembers:LIMIT}));
  if(!enabled)return;
  ensureGroups230(db);
  const events=createSystemEventStore(db),cache=new Map();
  const sql=s=>{if(!cache.has(s))cache.set(s,db.prepare(s));return cache.get(s);};
  const tx=fn=>db.transaction(fn).immediate();
  const fail=(code,status=400)=>check(false,code,status);
  const now=()=>clock();
  function text(s,max,min=0){
    check(typeof s==='string','GROUP_TEXT');
    const v=s.trim();
    check(v.length>=min&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v),'GROUP_TEXT');
    return v;
  }
  function choice(v,choices){check(choices.includes(v),'GROUP_VALUE');return v;}
  function bool(v){check(typeof v==='boolean','GROUP_VALUE');return v?1:0;}
  function integer(v,min,max){check(Number.isSafeInteger(v)&&v>=min&&v<=max,'GROUP_VALUE');return v;}
  function list(v,values){
    check(Array.isArray(v)&&v.length<=values.length&&v.every(x=>values.includes(x))&&new Set(v).size===v.length,'GROUP_RIGHTS');
    return json(values.filter(x=>v.includes(x)));
  }
  const byPrincipal=sql(`SELECT a.principal,a.id account FROM accounts200 a WHERE a.principal=?
    UNION ALL SELECT a.principal,a.id account FROM account_guests200 g JOIN accounts200 a ON a.id=g.account WHERE g.principal=?`);
  const accountFor=p=>byPrincipal.get(p,p);
  const canonical=p=>accountFor(p)?.principal||p;
  const idName=p=>sql(`SELECT COALESCE(NULLIF(i.display_name,''),NULLIF(u.display_name,''),'Участник FPChat') name,u.username_normalized username,
    COALESCE(s.allow_username_search,1) visible FROM (SELECT ? AS p) x LEFT JOIN user_identities i ON i.device_id=x.p
    LEFT JOIN user_profiles u ON u.device_id=x.p LEFT JOIN user_privacy_settings s ON s.device_id=x.p`).get(p);
  function actor(req,b){
    const s=current(req);
    if(s)return {principal:s.principal,account:s.account,guest:0,aliases:ownerDevices(s.account)};
    // Only a verified modern guest cookie; a caller-supplied UUID or legacy
    // recovery verifier is not an identity credential for group management.
    const p=b.principal;
    check(validID(p)&&!accountFor(p)&&owns(req,p),'GROUP_AUTH_REQUIRED',401);
    return {principal:p,account:null,guest:1,aliases:[p]};
  }
  function findGroup(id){
    check(validID(id),'GROUP_NOT_FOUND',404);
    const g=sql("SELECT * FROM groups230 WHERE id=? AND state='active'").get(id);
    check(g,'GROUP_NOT_FOUND',404);return g;
  }
  const member=(id,p)=>sql('SELECT * FROM group_members230 WHERE group_id=? AND principal=? AND active=1').get(id,p);
  const byMember=(id,m)=>sql('SELECT * FROM group_members230 WHERE group_id=? AND id=?').get(id,m);
  const activeMembers=id=>sql('SELECT * FROM group_members230 WHERE group_id=? AND active=1 ORDER BY joined,id').all(id);
  const count=id=>sql('SELECT count(*) n FROM group_members230 WHERE group_id=? AND active=1').get(id).n;
  const activeBan=(id,p)=>sql('SELECT * FROM group_bans230 WHERE group_id=? AND principal=? AND (until_at IS NULL OR until_at>?)').get(id,p,now());
  // Registered principals cannot use a linked former guest to bypass a ban.
  const banned=(g,a)=>a.aliases.some(p=>activeBan(g.id,p));
  const mustNotBan=(g,a)=>check(!banned(g,a),'GROUP_BANNED',403);
  function mine(g,a){
    const m=member(g.id,a.principal);
    // Account conversion is a separate, cryptographically bound migration.
    // Until then fail closed rather than create a duplicate alias membership.
    if(a.aliases.some(p=>p!==a.principal&&member(g.id,p)))fail('GROUP_IDENTITY_MIGRATION_REQUIRED',409);
    return m;
  }
  function needMember(g,a){
    const m=mine(g,a);
    check(m||g.kind!=='private','GROUP_NOT_FOUND',404);
    check(m&&!banned(g,a),'GROUP_MEMBER_REQUIRED',403);return m;
  }
  const {createRoleStore,ALL,PRESETS}=require('./group-roles230');
  const roles=createRoleStore({db,sql,check,now});
  const presencePrivacy=require('./presence-privacy187').createPresencePrivacy187(db);
  const photoAccess=require('./profile-cards206').createPhotoAccess(db);
  function memberPresence(viewer,target){
    const live=[...(sockets.get(target.principal)||[])].some(ws=>ws.readyState===1&&ws.visible===true&&
      (target.guest?ws.groupGuestVerified230:ws.session200&&(!ws.expires200||ws.expires200>now())));
    const hidden=photoAccess.relation(viewer.principal,target.principal).blocked;
    return presencePrivacy.project({device_id:target.principal,online:live},viewer.principal,{hidden,nowMs:now()});
  }
  function visibleOnline(g,viewer){
    return activeMembers(g.id).filter(target=>{const account=accountFor(target.principal);return (!account||account.principal===target.principal)&&memberPresence(viewer,target).online;}).length;
  }
  function groupCard(me,subject,includePhoto=false){
    // Both principals must still hold the canonical, unbanned membership in a live group.
    const shared=sql("SELECT g.id FROM groups230 g JOIN group_members230 v ON v.group_id=g.id AND v.principal=? AND v.active=1 JOIN group_members230 t ON t.group_id=g.id AND t.principal=? AND t.active=1 AND t.anonymous=0 WHERE g.state='active'").all(me.principal,subject);
    for(const {id} of shared){
      const g=findGroup(id),viewer={...me,aliases:ownerDevices(me.account)},targetAccount=accountFor(subject);
      if(!targetAccount||targetAccount.principal!==subject||banned(g,viewer)||banned(g,{aliases:ownerDevices(targetAccount.account)}))continue;
      if(viewer.aliases.some(p=>p!==me.principal&&member(id,p))||ownerDevices(targetAccount.account).some(p=>p!==subject&&member(id,p)))continue;
      return {name:idName(subject).name,presence:memberPresence(member(id,me.principal),member(id,subject)),avatarUrl:includePhoto?photoAccess.photoFor(me.principal,subject,{roomKnown:true})||null:null};
    }
    return null;
  }
  contacts201?.setGroupCard(groupCard);
  function admin(m,right){return ADMIN_RIGHTS.includes(right)&&roles.has(m,right);}
  function requireAdmin(m,right){check(admin(m,right),'GROUP_FORBIDDEN',403);}
  function canMember(g,m,right){return roles.has(m,right);}
  const audit=(g,m,action,subject=null,detail=null)=>{
    const time=now();
    sql('DELETE FROM group_audit230 WHERE created<?').run(time-AUDIT_AGE);
    sql('INSERT INTO group_audit230(group_id,actor,action,subject,detail,created) VALUES(?,?,?,?,?,?)')
      .run(g.id,m?.id||null,action,subject,detail===null?null:json(detail),time);
  };
  function sendInvalidation(p,id,keys=false){
    for(const ws of sockets.get(p)||[])if(ws.readyState===1&&(ws.session200||ws.groupGuestVerified230))try{ws.send(JSON.stringify({type:'group230:changed',groupId:id,keys:!!keys}));}catch{}
  }
  function notify(id,extra=null,keys=false){
    // Only invalidations; access and ciphertext are checked again through the API.
    queueMicrotask(()=>{if(!db.open)return;const g=sql("SELECT state FROM groups230 WHERE id=?").get(id);if(!g)return;
      for(const m of activeMembers(id))sendInvalidation(m.principal,id,keys);
      if(extra)sendInvalidation(extra,id,keys);
    });
  }
  // The existing typing server owns heartbeat/expiry/socket cleanup. This
  // adapter only authorises current group members and projects safe identities.
  function activityMember(g,p){
    const account=accountFor(p);
    if(account&&account.principal!==p)return null;
    const aliases=account?ownerDevices(account.account):[p];
    if(banned(g,{aliases})||aliases.some(id=>id!==p&&member(g.id,id)))return null;
    return member(g.id,p);
  }
  function activitySocket(g,m,ws){return ws.deviceId===m.principal&&ws.readyState===1&&ws.visible===true&&ws.activeGroup230===g.id&&
    (m.guest?ws.groupGuestVerified230:ws.session200&&ws.expires200>now());}
  const groupActivity={
    authorize(ws,id,activity){
      try{const g=findGroup(id),m=activityMember(g,ws.deviceId),right={typing:'text',photo:'photo_video',video:'photo_video',media:'photo_video',recording_audio:'voice',audio:'voice'}[activity];
        if(!m||m.anonymous||!right||!canMember(g,m,right)||!activitySocket(g,m,ws))return null;
        return {name:memberDto(m).name};
      }catch{return null;}
    },
    broadcast(id,principal,activity){
      try{const g=findGroup(id),sender=activityMember(g,principal);if(!sender||sender.anonymous)return;
        for(const target of activeMembers(id)){
          if(target.id===sender.id||!activityMember(g,target.principal))continue;
          const hidden=photoAccess.relation(target.principal,principal).blocked;
          if(!presencePrivacy.project({device_id:principal,online:true},target.principal,{hidden,nowMs:now()}).online)continue;
          const payload=JSON.stringify({type:'typing:update',roomId:'group230:'+id,deviceId:sender.id,displayName:memberDto(sender).name,typing:!!activity,activity:activity||null});
          for(const ws of sockets.get(target.principal)||[])if(activitySocket(g,target,ws))try{ws.send(payload);}catch{}
        }
      }catch{}
    }
  };
  const touch=(g,change=false)=>{const result=sql('UPDATE groups230 SET revision=revision+1,membership_revision=membership_revision+?,updated=? WHERE id=?').run(change?1:0,now(),g.id);notify(g.id,null,change);return result;};
  const event=(p,g,action,ref,payload={})=>events.add({
    deviceId:p,eventType:'group230_'+action,refType:'group230',refId:ref,
    dedupeKey:'group230:'+action+':'+ref,payload:{groupId:g.id,title:g.title,...payload}
  });
  function memberDto(m,viewer=null){
    const p=idName(m.principal);
    const role=roles.role(m);
    return {id:m.id,name:p.name,username:p.visible&&(!viewer||!photoAccess.relation(viewer.principal,m.principal).blocked)?p.username||null:null,role:m.role,guest:!!m.guest,
      anonymous:!!m.anonymous,joined:m.joined,roleId:role?.id||null,roleName:role?.name||'',roleColor:role?.color||null,roleRank:role?.rank??-1,showRoleLabel:!!role?.label};
  }
  function publicDto(g,a,m=null){
    return {id:g.id,title:g.title,description:g.description,type:g.kind,count:count(g.id),created:g.created,
      requests:!!g.requests,member:!!m,role:m?.role||null,avatar:sql('SELECT jpeg FROM group_avatars230 WHERE group_id=?').get(g.id)?.jpeg||null,
      banned:banned(g,a),messaging:true};
  }
  function fullDto(g,a,m){
    return {...publicDto(g,a,m),online:visibleOnline(g,m),history:g.history,rights:arr(g.rights),slowSeconds:g.slow_seconds,
      revision:g.revision,membershipRevision:g.membership_revision,me:{...memberDto(m),rights:roles.permissions(m).filter(r=>ADMIN_RIGHTS.includes(r)),permissions:roles.permissions(m),
        historyFloor:m.history_floor,denied:arr(m.denied),restrictedUntil:m.restricted_until}};
  }
  function addLink(g,m,b={}){
    const main=bool(b.main??false),approval=bool(b.approval??false),label=text(b.label??(main?'Основная ссылка':'Приглашение'),60,1);
    const expires=b.expires===null||b.expires===undefined?null:integer(b.expires,now()+1000,now()+365*DAY);
    const max=b.maxUses===null||b.maxUses===undefined?null:integer(b.maxUses,1,10000);
    check(sql('SELECT count(*) n FROM group_links230 WHERE group_id=? AND revoked=0').get(g.id).n<100,'GROUP_LINK_LIMIT',409);
    if(main)check(!sql('SELECT 1 FROM group_links230 WHERE group_id=? AND main=1 AND revoked=0').get(g.id),'GROUP_MAIN_LINK_EXISTS',409);
    const id=uuid(),code=token();
    sql('INSERT INTO group_links230(id,group_id,code,label,main,approval,expires,max_uses,created,creator) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(id,g.id,code,label,main,approval,expires,max,now(),m.id);
    return sql('SELECT * FROM group_links230 WHERE id=?').get(id);
  }
  const linkDto=l=>({id:l.id,code:l.code,label:l.label,main:!!l.main,approval:!!l.approval,expires:l.expires,maxUses:l.max_uses,uses:l.uses,created:l.created});
  function validLink(l){
    check(l&&!l.revoked&&(l.expires===null||l.expires>now())&&(l.max_uses===null||l.uses<l.max_uses),'GROUP_LINK_INVALID',404);
    return l;
  }
  function findLink(code){check(validToken(code),'GROUP_LINK_INVALID',404);return validLink(sql('SELECT * FROM group_links230 WHERE code=?').get(code));}
  function admit(g,a,source,link=null){
    mustNotBan(g,a);
    const existing=mine(g,a);if(existing)return existing;
    check(count(g.id)<LIMIT,'GROUP_FULL',409);
    if(link){
      validLink(link);
      check(sql('UPDATE group_links230 SET uses=uses+1 WHERE id=? AND revoked=0 AND (max_uses IS NULL OR uses<max_uses)').run(link.id).changes,'GROUP_LINK_INVALID',404);
    }
    const id=uuid(),revision=g.membership_revision+1;
    sql(`INSERT INTO group_members230(id,group_id,principal,guest,role,joined,joined_revision,history_floor)
      VALUES(?,?,?,?,'member',?,?,?) ON CONFLICT(group_id,principal) DO UPDATE SET
      guest=excluded.guest,role='member',role_id=NULL,rights='[]',anonymous=0,active=1,joined=excluded.joined,
      joined_revision=excluded.joined_revision,history_floor=excluded.history_floor,denied='[]',restricted_until=NULL`)
      .run(id,g.id,a.principal,a.guest,now(),revision,g.history==='visible'?0:revision);
    const m=member(g.id,a.principal);touch(g,true);
    sql("UPDATE group_requests230 SET status='accepted',decided=? WHERE group_id=? AND principal=? AND status='pending'").run(now(),g.id,a.principal);
    sql("UPDATE group_invites230 SET status='accepted',decided=? WHERE group_id=? AND target=? AND status='pending'").run(now(),g.id,a.principal);
    audit(g,m,'join',m.id,{source});
    return m;
  }
  function requestJoin(g,a,link=null){
    mustNotBan(g,a);check(!mine(g,a),'GROUP_ALREADY_MEMBER',409);
    check(!!g.requests,'GROUP_REQUESTS_DISABLED',403);
    if(link){check(link.approval,'GROUP_FORBIDDEN',403);validLink(link);}
    else check(g.kind==='closed','GROUP_FORBIDDEN',403);
    check(count(g.id)<LIMIT,'GROUP_FULL',409);
    const old=sql('SELECT * FROM group_requests230 WHERE group_id=? AND principal=? ORDER BY created DESC,rowid DESC LIMIT 1').get(g.id,a.principal);
    if(old?.status==='pending')return old;
    check(!old||old.status==='cancelled'||(old.decided??old.created)<=now()-60000,'GROUP_REQUEST_COOLDOWN',429);
    check(sql("SELECT count(*) n FROM group_requests230 WHERE group_id=? AND status='pending'").get(g.id).n<500,'GROUP_REQUEST_LIMIT',409);
    const id=uuid();
    sql("INSERT INTO group_requests230(id,group_id,principal,guest,link_id,status,created) VALUES(?,?,?,?,?,'pending',?)")
      .run(id,g.id,a.principal,a.guest,link?.id||null,now());
    for(const m of activeMembers(g.id))if(admin(m,'approve'))event(m.principal,g,'request',id,{name:idName(a.principal).name});
    audit(g,null,'request',id);
    return sql('SELECT * FROM group_requests230 WHERE id=?').get(id);
  }
  function invitePerson(g,m,a,{contactId,username}){
    check(a.account,'GROUP_REGISTERED_REQUIRED',403);
    check(canMember(g,m,'invite'),'GROUP_FORBIDDEN',403);
    let subject;
    if(username!==undefined){
      check(typeof username==='string'&&username.length<=64&&!contactId,'GROUP_USER_NOT_FOUND',404);
      const profile=userBlocks?.resolveUsername(username.trim().replace(/^@/,''));
      check(profile?.device_id&&profile.role!=='service'&&idName(profile.device_id).visible&&canonical(profile.device_id)===profile.device_id,'GROUP_USER_NOT_FOUND',404);
      check(!userBlocks?.relationship(a.principal,profile.device_id)?.communicationBlocked,'GROUP_USER_NOT_FOUND',404);
      subject=profile.device_id;
    }else{
      const contact=sql('SELECT subject FROM contacts201 WHERE owner=? AND id=?').get(a.account,contactId);
      check(contact,'GROUP_CONTACT_NOT_FOUND',404);subject=contact.subject;
    }
    const p=canonical(subject),target={principal:p,aliases:accountFor(p)?ownerDevices(accountFor(p).account):[p]};
    check(p!==a.principal&&!member(g.id,p)&&!banned(g,target),'GROUP_INVITE_UNAVAILABLE',409);
    check(!userBlocks?.relationship(a.principal,p)?.communicationBlocked,'GROUP_INVITE_UNAVAILABLE',409);
    check(sql('SELECT allow_chat_requests FROM user_privacy_settings WHERE device_id=?').get(p)?.allow_chat_requests!==0,'GROUP_INVITE_UNAVAILABLE',409);
    check(count(g.id)<LIMIT,'GROUP_FULL',409);
    sql("UPDATE group_invites230 SET status='expired',decided=? WHERE group_id=? AND target=? AND status='pending' AND expires<=?").run(now(),g.id,p,now());
    const prev=sql('SELECT * FROM group_invites230 WHERE group_id=? AND target=? ORDER BY created DESC,rowid DESC LIMIT 1').get(g.id,p);
    if(prev?.status==='pending')return prev.id;
    check(!prev||(prev.decided??prev.created)<=now()-15*60000,'GROUP_INVITE_COOLDOWN',429);
    check(sql(`SELECT count(*) n FROM group_invites230 i JOIN group_members230 m ON m.id=i.inviter
      WHERE i.target=? AND m.principal=? AND i.created>?`).get(p,a.principal,now()-15*60000).n<5,'GROUP_INVITE_COOLDOWN',429);
    check(sql("SELECT count(*) n FROM group_invites230 WHERE group_id=? AND status='pending' AND expires>?").get(g.id,now()).n<500,'GROUP_INVITE_LIMIT',409);
    const id=uuid();
    sql("INSERT INTO group_invites230(id,group_id,target,inviter,status,created,expires) VALUES(?,?,?,?,'pending',?,?)").run(id,g.id,p,m.id,now(),now()+INVITE_AGE);
    event(p,g,'invite',id,{inviter:idName(a.principal).name});
    audit(g,m,'invite',id);
    return id;
  }
  function removeMember(g,target,m,action,until=null){
    check(target&&target.active&&target.role!=='owner'&&target.id!==m.id,'GROUP_FORBIDDEN',403);
    check(roles.manage(m,target),'GROUP_FORBIDDEN',403);
    if(action==='ban')sql('INSERT INTO group_bans230(group_id,principal,member_id,created,until_at) VALUES(?,?,?,?,?) ON CONFLICT(group_id,principal) DO UPDATE SET member_id=excluded.member_id,created=excluded.created,until_at=excluded.until_at')
      .run(g.id,target.principal,target.id,now(),until);
    sql("UPDATE group_members230 SET active=0,anonymous=0 WHERE id=?").run(target.id);
    sql("UPDATE group_invites230 SET status='cancelled',decided=? WHERE group_id=? AND (target=? OR inviter=?) AND status='pending'").run(now(),g.id,target.principal,target.id);
    sql("UPDATE group_requests230 SET status='cancelled',decided=? WHERE group_id=? AND principal=? AND status='pending'").run(now(),g.id,target.principal);
    touch(g,true);audit(g,m,action,target.id,action==='ban'?{until}:null);
    event(target.principal,g,action,uuid(),{});notify(g.id,target.principal);
  }
  function targetActor(p,guest){
    const a=accountFor(p);
    // An application submitted as a guest cannot silently upgrade to a
    // different principal after registration. Resubmit with the account.
    check(!a||a.principal===p,'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
    return {principal:p,guest:a?0:guest,account:a?.account||null,aliases:a?ownerDevices(a.account):[p]};
  }

  // Reuse account POST wrapper: validated same-origin JSON, cookies, rate
  // limits and the existing session expiry/block checks. No new auth scheme.
  const route=(name,fn)=>post('groups230/'+name,(req,res,b)=>{
    check(!Array.isArray(b),'GROUP_VALUE');
    for(const key of ['id','memberId','contactId','requestId','inviteId','linkId'])if(Object.hasOwn(b,key))check(validID(b[key]),'GROUP_VALUE');
    const a=actor(req,b);limit?.('groups230-principal:'+a.principal,240);return fn(a,b,req);
  });
  const messaging=require('./groups230-messaging').installMessaging({
    db,roomQueries,route,tx,sql,check,now,findGroup,needMember,activeMembers,byMember,canMember,admin,canManage:roles.manage,memberDto,audit,fullDto,idName,accountFor,banned,ownerDevices,notify,mentionCandidates,notifyPersonal:(g,m)=>queueMicrotask(()=>{if(db.open)sendInvalidation(m.principal,g.id);}),
    notifyMessage:(groupId,messageId,sender)=>queueMicrotask(()=>{if(db.open)notifyGroupMessage?.({groupId,messageId,sender});})
  });
  route('create',(a,b)=>tx(()=>{
    check(a.account,'GROUP_REGISTERED_REQUIRED',403);
    const title=text(b.title,100,1),kind=choice(b.type??'private',TYPES),
      description=text(b.description??'',500),history=choice(b.history??'hidden',HISTORY);
    const id=uuid(),m=uuid(),time=now();
    check(sql("SELECT count(*) n FROM group_members230 m JOIN groups230 g ON g.id=m.group_id WHERE m.principal=? AND m.role='owner' AND g.state='active'").get(a.principal).n<100,'GROUP_OWNER_LIMIT',409);
    sql('INSERT INTO groups230(id,title,search_title,description,kind,history,requests,rights,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(id,title,normalize(title),description,kind,history,bool(b.requests??true),json(DEFAULT_RIGHTS),time,time);
    sql("INSERT INTO group_members230(id,group_id,principal,guest,role,joined,joined_revision,history_floor) VALUES(?,?,?,0,'owner',?,1,0)").run(m,id,a.principal,time);
    const g=findGroup(id);roles.init(g);const own=member(id,a.principal);
    const link=addLink(g,own,{main:true,approval:kind==='closed',label:'Основная ссылка'});
    audit(g,own,'create',null,{type:kind,history});return {group:fullDto(g,a,own),mainLink:linkDto(link)};
  }));
  route('search',(a,b)=>{
    const q=normalize(text(b.q,100,1)),offset=integer(b.offset??0,0,10000);
    const rows=sql("SELECT * FROM groups230 WHERE state='active' AND kind IN ('open','closed') AND instr(search_title,?)>0 ORDER BY search_title,id LIMIT 31 OFFSET ?").all(q,offset);
    return {groups:rows.slice(0,30).map(g=>publicDto(g,a,member(g.id,a.principal))),next:rows.length>30?offset+30:null};
  });
  route('list',a=>{
    const rows=sql("SELECT g.* FROM groups230 g JOIN group_members230 m ON g.id=m.group_id WHERE m.principal=? AND m.active=1 AND g.state='active' ORDER BY g.updated DESC,g.id").all(a.principal);
    return {groups:rows.filter(g=>!banned(g,a)).map(g=>{const m=member(g.id,a.principal);return {...publicDto(g,a,m),...messaging.preview(g,m)};})};
  });
  route('info',(a,b)=>{
    const g=findGroup(b.id),m=mine(g,a);
    if(!m){check(g.kind!=='private','GROUP_NOT_FOUND',404);return {group:publicDto(g,a)};}
    mustNotBan(g,a);return {group:fullDto(g,a,m)};
  });
  function mentionCandidates(g,m){
    return activeMembers(g.id).filter(target=>target.id!==m.id&&!target.anonymous&&!!activityMember(g,target.principal)&&!photoAccess.relation(m.principal,target.principal).blocked)
      .map(memberDto).filter(target=>!!target.username).map(target=>({id:target.id,name:target.name,username:target.username}));
  }
  route('thread/mention-candidates',(a,b)=>{
    const g=findGroup(b.id),m=needMember(g,a);
    return {people:mentionCandidates(g,m)};
  });
  route('members',(a,b)=>{
    const g=findGroup(b.id),m=needMember(g,a);
    // The anonymous mode only conceals authorship; do not provide private
    // principal IDs or administrative permissions to ordinary members.
    return {members:activeMembers(g.id).map(x=>({...memberDto(x,m),...(admin(m,'roles')?{rights:roles.permissions(x)}:{}),...(admin(m,'restrict')&&roles.manage(m,x)?{denied:arr(x.denied),restrictedUntil:x.restricted_until}:{})}))};
  });
  // Use the same publication/privacy resolver as personal-chat avatars.
  // Member IDs are opaque, and the shared-group audience is verified here.
  function canContact(a,target){return !!(contacts201&&a.account&&target?.active&&!target.guest&&!target.anonymous&&target.principal!==a.principal&&accountFor(target.principal)?.principal===target.principal&&!photoAccess.relation(a.principal,target.principal).blocked);}
  route('contact',(a,b)=>{
    const g=findGroup(b.id);needMember(g,a);check(validID(b.memberId),'GROUP_VALUE');const target=byMember(g.id,b.memberId);
    check(canContact(a,target),'CONTACT_UNAVAILABLE',404);return contacts201.addGroupMember(a,target.principal);
  });
  function canBlockMember(g,m,target){return !!(userBlocks&&target?.active&&target.id!==m.id&&!target.anonymous&&activityMember(g,target.principal));}
  route('member-block',(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a),target=byMember(g.id,b.memberId);
    check(typeof b.blocked==='boolean'&&canBlockMember(g,m,target),'GROUP_MEMBER_REQUIRED',403);
    const own=userBlocks.relationship(a.principal,target.principal).blockedByMe;
    if(b.blocked)check(userBlocks.block(a.principal,target.principal).ok,'GROUP_FORBIDDEN',403);
    else if(own)check(userBlocks.unblock(own.public_id,a.principal).ok,'GROUP_FORBIDDEN',403);
    // Personal action, no public group audit or moderation change.
    queueMicrotask(()=>{if(db.open){sendInvalidation(a.principal,g.id);sendInvalidation(target.principal,g.id);}});
    return {blockedByMe:!!userBlocks.relationship(a.principal,target.principal).blockedByMe};
  }));
  route('people',(a,b)=>{
    const g=findGroup(b.id),m=needMember(g,a);
    check(Array.isArray(b.memberIds)&&b.memberIds.length<=20&&b.memberIds.every(validID),'GROUP_VALUE');
    return {people:[...new Set(b.memberIds)].flatMap(id=>{
      const target=byMember(g.id,id);
      if(!target?.active||target.guest&&accountFor(target.principal))return [];
      const canAddContact=canContact(a,target);
      return [{...memberDto(target,m),...memberPresence(m,target),canBlock:canBlockMember(g,m,target),blockedByMe:!!userBlocks?.relationship(a.principal,target.principal).blockedByMe,avatarUrl:photoAccess.photoFor(m.principal,target.principal,{roomKnown:true})||null,canAddContact,contactId:canAddContact?contacts201.contactId(a,target.principal):null}];
    })};
  });
  route('avatar',(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a);check(canMember(g,m,'info'),'GROUP_FORBIDDEN',403);
    if(b.jpeg===null)sql('DELETE FROM group_avatars230 WHERE group_id=?').run(g.id);
    else{
      check(typeof b.jpeg==='string'&&b.jpeg.length<=90000&&/^[A-Za-z0-9+/]+={0,2}$/.test(b.jpeg),'GROUP_AVATAR');
      const data=Buffer.from(b.jpeg,'base64');
      check(data.length>=4&&data.length<=65536&&data.toString('base64')===b.jpeg&&data[0]===255&&data[1]===216&&data.at(-2)===255&&data.at(-1)===217,'GROUP_AVATAR');
      sql('INSERT INTO group_avatars230 VALUES(?,?) ON CONFLICT(group_id) DO UPDATE SET jpeg=excluded.jpeg').run(g.id,b.jpeg);
    }
    touch(g);audit(g,m,'avatar');return {revision:findGroup(g.id).revision};
  }));
  route('settings',(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a),p=b.patch;
    check(p&&typeof p==='object'&&!Array.isArray(p),'GROUP_VALUE');
    const keys=Object.keys(p),allowed=['title','description','type','history','requests','rights','slowSeconds'];
    check(keys.length&&keys.every(k=>allowed.includes(k)),'GROUP_VALUE');
    check(keys.every(k=>['title','description'].includes(k))?canMember(g,m,'info'):admin(m,'settings'),'GROUP_FORBIDDEN',403);
    // Discovery and history policy change the privacy boundary; owner only.
    if(keys.some(k=>['type','history','rights'].includes(k)))check(m.role==='owner','GROUP_FORBIDDEN',403);
    const title=p.title===undefined?g.title:text(p.title,100,1),description=p.description===undefined?g.description:text(p.description,500);
    const type=p.type===undefined?g.kind:choice(p.type,TYPES),history=p.history===undefined?g.history:choice(p.history,HISTORY);
    const requests=p.requests===undefined?g.requests:bool(p.requests),rights=p.rights===undefined?g.rights:list(p.rights,MEMBER_RIGHTS);
    const slow=p.slowSeconds===undefined?g.slow_seconds:choice(p.slowSeconds,SLOW);
    // Optimistic revision prevents a stale screen overwriting newer settings.
    check(b.revision===g.revision,'GROUP_REVISION_CONFLICT',409);
    sql('UPDATE groups230 SET title=?,search_title=?,description=?,kind=?,history=?,requests=?,rights=?,slow_seconds=? WHERE id=?')
      .run(title,normalize(title),description,type,history,requests,rights,slow,g.id);
    if(p.rights!==undefined)roles.setBaseline(g,arr(rights));
    if(!requests||type!==g.kind)sql("UPDATE group_requests230 SET status='cancelled',decided=? WHERE group_id=? AND status='pending'").run(now(),g.id);
    touch(g);audit(g,m,'settings',null,{fields:keys});
    return {group:fullDto(findGroup(g.id),a,m)};
  }));
  route('join',(a,b)=>tx(()=>{
    const g=findGroup(b.id);check(g.kind!=='private','GROUP_NOT_FOUND',404);check(g.kind==='open','GROUP_FORBIDDEN',403);
    const m=admit(g,a,'open');return {group:fullDto(findGroup(g.id),a,m)};
  }));
  route('request',(a,b)=>tx(()=>{
    const g=findGroup(b.id);check(g.kind!=='private','GROUP_NOT_FOUND',404);const r=requestJoin(g,a);
    return {requestId:r.id,status:r.status};
  }));
  route('request/withdraw',(a,b)=>tx(()=>{
    const r=sql('SELECT * FROM group_requests230 WHERE id=? AND principal=?').get(b.requestId,a.principal);
    check(r,'GROUP_REQUEST_NOT_FOUND',404);
    check(r.status==='pending','GROUP_REQUEST_RESOLVED',409);
    sql("UPDATE group_requests230 SET status='withdrawn',decided=? WHERE id=?").run(now(),r.id);
    return {status:'withdrawn'};
  }));
  route('requests',(a,b)=>{
    const g=findGroup(b.id),m=needMember(g,a);requireAdmin(m,'approve');
    return {requests:sql("SELECT * FROM group_requests230 WHERE group_id=? AND status='pending' ORDER BY created,id LIMIT 500").all(g.id)
      .map(r=>({id:r.id,name:idName(r.principal).name,guest:!!r.guest,created:r.created,viaLink:!!r.link_id}))};
  });
  route('request/resolve',(a,b)=>tx(()=>{
    const r=sql('SELECT * FROM group_requests230 WHERE id=?').get(b.requestId);
    check(r,'GROUP_REQUEST_NOT_FOUND',404);const g=findGroup(r.group_id),m=needMember(g,a);requireAdmin(m,'approve');
    check(r.status==='pending','GROUP_REQUEST_RESOLVED',409);
    const accept=bool(b.accept);
    if(accept){
      check(g.requests,'GROUP_REQUESTS_DISABLED',403);
      const link=r.link_id?validLink(sql('SELECT * FROM group_links230 WHERE id=? AND group_id=?').get(r.link_id,g.id)):null;
      check(link||g.kind==='closed','GROUP_FORBIDDEN',403);
      admit(g,targetActor(r.principal,r.guest),'request',link);
    }
    sql('UPDATE group_requests230 SET status=?,decided=? WHERE id=?').run(accept?'accepted':'rejected',now(),r.id);
    event(r.principal,g,accept?'request_accepted':'request_rejected',r.id);
    audit(g,m,accept?'approve':'reject',r.id);
    return {status:accept?'accepted':'rejected'};
  }));
  route('invite',(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a);
    return {inviteId:invitePerson(g,m,a,b)};
  }));
  route('invitations',a=>{
    const rows=sql(`SELECT i.*,g.title,g.description,g.kind FROM group_invites230 i JOIN groups230 g ON g.id=i.group_id
      WHERE i.target=? AND g.state='active' AND i.status='pending' AND i.expires>? ORDER BY i.created DESC LIMIT 100`).all(a.principal,now());
    return {invitations:rows.map(i=>({id:i.id,groupId:i.group_id,title:i.title,description:i.description,type:i.kind,expires:i.expires,
      inviter:idName(byMember(i.group_id,i.inviter)?.principal||'').name}))};
  });
  route('invite/resolve',(a,b)=>tx(()=>{
    const i=sql('SELECT * FROM group_invites230 WHERE id=? AND target=?').get(b.inviteId,a.principal);
    check(i,'GROUP_INVITE_NOT_FOUND',404);const g=findGroup(i.group_id);
    check(i.status==='pending'&&i.expires>now(),'GROUP_INVITE_RESOLVED',409);
    const accept=bool(b.accept),inviter=byMember(g.id,i.inviter);
    if(accept){
      check(inviter?.active&&canMember(g,inviter,'invite')&&!userBlocks?.relationship(inviter.principal,a.principal)?.communicationBlocked,'GROUP_INVITE_UNAVAILABLE',409);
      admit(g,a,'invite');
    }
    sql('UPDATE group_invites230 SET status=?,decided=? WHERE id=?').run(accept?'accepted':'rejected',now(),i.id);
    if(inviter?.active&&inviter.role!=='owner')event(inviter.principal,g,accept?'invite_accepted':'invite_rejected',i.id,{name:idName(a.principal).name});
    audit(g,member(g.id,a.principal),'invite_'+(accept?'accepted':'rejected'),i.id);
    return {status:accept?'accepted':'rejected'};
  }));
  route('invitation/status',(a,b)=>{
    const i=sql('SELECT * FROM group_invites230 WHERE id=? AND target=?').get(b.inviteId,a.principal);
    check(i,'GROUP_INVITE_NOT_FOUND',404);
    const g=sql('SELECT state FROM groups230 WHERE id=?').get(i.group_id);
    return {status:g?.state!=='active'?'cancelled':i.status==='pending'&&i.expires<=now()?'expired':i.status};
  });
  route('request/status',(a,b)=>{
    const r=sql('SELECT * FROM group_requests230 WHERE id=?').get(b.requestId);
    check(r,'GROUP_REQUEST_NOT_FOUND',404);
    if(r.principal!==a.principal){
      const g=findGroup(r.group_id),m=needMember(g,a);requireAdmin(m,'approve');
    }
    return {status:r.status};
  });
  // Batch status projection for the existing FPChat system timeline.
  // It avoids a query per card and never exposes another user's invitation.
  route('event-states',(a,b)=>{
    const invites=b.invites??[],requests=b.requests??[];
    check(Array.isArray(invites)&&Array.isArray(requests)&&invites.length+requests.length<=100&&
      [...invites,...requests].every(validID),'GROUP_VALUE');
    const result={invites:{},requests:{}};
    for(const id of new Set(invites)){
      const i=sql('SELECT i.status,i.expires,g.state FROM group_invites230 i JOIN groups230 g ON g.id=i.group_id WHERE i.id=? AND i.target=?').get(id,a.principal);
      if(i)result.invites[id]=i.state!=='active'?'cancelled':i.status==='pending'&&i.expires<=now()?'expired':i.status;
    }
    for(const id of new Set(requests)){
      const r=sql('SELECT r.*,g.state FROM group_requests230 r JOIN groups230 g ON g.id=r.group_id WHERE r.id=?').get(id);
      if(r&&(r.principal===a.principal||r.state==='active'&&admin(member(r.group_id,a.principal),'approve')&&!banned({id:r.group_id},a)))result.requests[id]=r.status;
    }
    return {states:result};
  });
  route('links',(a,b)=>{
    const g=findGroup(b.id),m=needMember(g,a);requireAdmin(m,'links');
    return {links:sql('SELECT * FROM group_links230 WHERE group_id=? AND revoked=0 ORDER BY main DESC,created,id').all(g.id).map(linkDto)};
  });
  route('link/create',(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a);requireAdmin(m,'links');
    const l=addLink(g,m,b);audit(g,m,'link_create',l.id);return {link:linkDto(l)};
  }));
  route('link/revoke',(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a);requireAdmin(m,'links');
    check(sql('UPDATE group_links230 SET revoked=1 WHERE group_id=? AND id=? AND revoked=0').run(g.id,b.linkId).changes,'GROUP_LINK_INVALID',404);
    sql("UPDATE group_requests230 SET status='cancelled',decided=? WHERE group_id=? AND link_id=? AND status='pending'").run(now(),g.id,b.linkId);
    audit(g,m,'link_revoke',b.linkId);return {};
  }));
  route('link/preview',(a,b)=>{
    const l=findLink(b.code),g=findGroup(l.group_id);mustNotBan(g,a);
    return {group:publicDto(g,a,mine(g,a)),approval:!!l.approval};
  });
  route('link/join',(a,b)=>tx(()=>{
    const l=findLink(b.code),g=findGroup(l.group_id);mustNotBan(g,a);
    const existing=mine(g,a);if(existing)return {group:fullDto(g,a,existing)};
    if(l.approval){const r=requestJoin(g,a,l);return {requestId:r.id,status:r.status};}
    const m=admit(g,a,'link',l);return {group:fullDto(findGroup(g.id),a,m)};
  }));
  route('roles/list',(a,b)=>{
    const g=findGroup(b.id),m=needMember(g,a);
    return {roles:roles.all(g.id).map(r=>roles.dto(r,admin(m,'roles'))),permissions:ALL,presets:PRESETS,revision:g.revision};
  });
  for(const action of ['create','update','delete','reorder','preset'])route('roles/'+action,(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a);requireAdmin(m,'roles');
    check(b.revision===g.revision,'GROUP_REVISION_CONFLICT',409);
    let id=null;
    if(action==='create')id=roles.create(g,m,b);
    else if(action==='update')roles.update(g,m,b);
    else if(action==='delete')roles.remove(g,m,b.roleId);
    else if(action==='reorder')roles.reorder(g,m,b.roleIds);
    else roles.preset(g,m,b.preset);
    touch(g);audit(g,m,'roles_'+action,id||b.roleId||null);
    return {roleId:id,revision:findGroup(g.id).revision};
  }));
  route('role',(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a);requireAdmin(m,'roles');
    const target=byMember(g.id,b.memberId);
    check(target?.active&&!target.guest&&accountFor(target.principal)?.principal===target.principal&&roles.manage(m,target),'GROUP_FORBIDDEN',403);
    check(b.revision===g.revision,'GROUP_REVISION_CONFLICT',409);
    const r=roles.get(g.id,b.roleId);
    check(r&&r.id!=='guest'&&roles.lower(m,r)&&roles.subset(m,JSON.parse(r.rights)),'GROUP_FORBIDDEN',403);
    // A custom role with administrative abilities needs the old coarse admin
    // marker for the legacy DB constraint, not for authorization.
    const ar=JSON.parse(r.rights).filter(x=>ADMIN_RIGHTS.includes(x));
    sql('UPDATE group_members230 SET role=?,role_id=?,rights=?,anonymous=0 WHERE id=?').run(ar.length?'admin':'member',r.id,json(ar),target.id);
    touch(g);audit(g,m,'role',target.id,{roleId:r.id});return {};
  }));
  route('anonymous',(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a);requireAdmin(m,'anonymous');
    sql("UPDATE group_members230 SET anonymous=?,role=CASE WHEN role='owner' THEN role WHEN ?=1 THEN 'admin' ELSE role END WHERE id=?").run(bool(b.enabled),bool(b.enabled),m.id);
    touch(g);audit(g,m,'anonymous',m.id,{enabled:b.enabled});return {};
  }));
  route('restrict',(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a);requireAdmin(m,'restrict');
    const target=byMember(g.id,b.memberId);
    check(target?.active&&roles.manage(m,target),'GROUP_FORBIDDEN',403);
    const denied=list(b.denied,ALL),until=b.until===null||b.until===undefined?null:integer(b.until,now()+1000,now()+365*DAY);
    // Lifting/shortening an active restriction can grant rights just as a role
    // assignment can. A delegated moderator must hold every right they restore.
    const currentDenialActive=target.restricted_until===null||target.restricted_until>now();
    if(currentDenialActive){
      const next=arr(denied),targetRights=arr(roles.role(target)?.rights||'[]');
      const shorter=until!==null&&(target.restricted_until===null||until<target.restricted_until);
      const restored=arr(target.denied).filter(right=>targetRights.includes(right)&&(!next.includes(right)||shorter));
      check(roles.subset(m,restored),'GROUP_FORBIDDEN',403);
    }
    sql('UPDATE group_members230 SET denied=?,restricted_until=? WHERE id=?').run(denied,until,target.id);
    touch(g);audit(g,m,'restrict',target.id,{denied:arr(denied),until});return {};
  }));
  for(const action of ['remove','ban'])route(action,(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a);requireAdmin(m,action);
    const until=action==='ban'&&b.until!=null?integer(b.until,now()+1000,now()+365*DAY):null;
    removeMember(g,byMember(g.id,b.memberId),m,action,until);return {};
  }));
  route('bans',(a,b)=>{
    const g=findGroup(b.id),m=needMember(g,a);requireAdmin(m,'ban');
    return {bans:sql('SELECT * FROM group_bans230 WHERE group_id=? AND (until_at IS NULL OR until_at>?) ORDER BY created DESC').all(g.id,now())
      .map(x=>({memberId:x.member_id,name:idName(x.principal).name,created:x.created,until:x.until_at}))};
  });
  route('unban',(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a);requireAdmin(m,'ban');
    check(roles.manage(m,byMember(g.id,b.memberId)),'GROUP_FORBIDDEN',403);
    check(sql('DELETE FROM group_bans230 WHERE group_id=? AND member_id=?').run(g.id,b.memberId).changes,'GROUP_BAN_NOT_FOUND',404);
    audit(g,m,'unban',b.memberId);return {};
  }));
  route('leave',(a,b)=>tx(()=>{
    const g=findGroup(b.id),m=needMember(g,a);check(m.role!=='owner','GROUP_OWNER_MUST_TRANSFER',409);
    sql("UPDATE group_members230 SET anonymous=0,active=0 WHERE id=?").run(m.id);
    sql("UPDATE group_invites230 SET status='cancelled',decided=? WHERE group_id=? AND inviter=? AND status='pending'").run(now(),g.id,m.id);
    touch(g,true);audit(g,m,'leave',m.id);return {};
  }));
  route('audit',(a,b)=>{
    const g=findGroup(b.id),m=needMember(g,a);requireAdmin(m,'audit');
    return {events:sql('SELECT id,actor,action,subject,detail,created FROM group_audit230 WHERE group_id=? AND created>=? ORDER BY created DESC,id DESC LIMIT 100').all(g.id,now()-AUDIT_AGE)
      .map(x=>({...x,detail:x.detail?JSON.parse(x.detail):null}))};
  });
  for(const action of ['transfer','delete'])route(action,async(a,b,req)=>{
    check(needMember(findGroup(b.id),a).role==='owner','GROUP_FORBIDDEN',403);
    await confirm(req,b.password);
    // Password verification yields; session, ownership and target are
    // rechecked in the transaction before any mutation.
    return tx(()=>{
      const live=actor(req,b);check(live.principal===a.principal,'GROUP_FORBIDDEN',403);
      const g=findGroup(b.id),m=needMember(g,live);check(m.role==='owner','GROUP_FORBIDDEN',403);
      if(action==='transfer'){
        const target=byMember(g.id,b.memberId);
        check(target?.active&&!target.guest&&target.id!==m.id&&accountFor(target.principal)?.principal===target.principal,'GROUP_FORBIDDEN',403);
        sql("UPDATE group_members230 SET role='member',role_id='member',rights='[]',anonymous=0 WHERE id=?").run(m.id);
        sql("UPDATE group_members230 SET role='owner',role_id='owner',rights='[]',anonymous=0,denied='[]',restricted_until=NULL WHERE id=?").run(target.id);
        touch(g);audit(g,m,'transfer',target.id);return {};
      }
      sql("UPDATE groups230 SET state='deleted',revision=revision+1,membership_revision=membership_revision+1,updated=? WHERE id=?").run(now(),g.id);
      sql('UPDATE group_links230 SET revoked=1 WHERE group_id=?').run(g.id);
      sql("UPDATE group_requests230 SET status='cancelled',decided=? WHERE group_id=? AND status='pending'").run(now(),g.id);
      sql("UPDATE group_invites230 SET status='cancelled',decided=? WHERE group_id=? AND status='pending'").run(now(),g.id);
      audit(g,m,'delete');notify(g.id);return {};
    });
  });
  // Physical retention as well as the 48-hour read boundary. No per-group
  // timers; tests may close a database before the periodic maintenance tick.
  const purge=setInterval(()=>{if(db.open)sql('DELETE FROM group_audit230 WHERE created<?').run(now()-AUDIT_AGE);},60000);
  purge.unref();
  function authorizeRoomForward(req,source,kind,room,device){
    const a=actor(req,source),policy=require('./forward-privacy215').store(db);
    check(policy.owner(a.principal)===policy.owner(device,room.public_id),'FORWARD_SOURCE_ACTOR_MISMATCH',403);
    return messaging.authorizeForward(a,source,kind).origin;
  }
  // Called in the same IMMEDIATE transaction as account registration, only
  // for the original verified cookie guest. Member IDs, envelopes, history
  // floors, bans, restrictions and existing guest role rights are retained.
  function upgradeGuest(principal,rewrap,verified){
    const old=sql('SELECT * FROM group_identities230 WHERE principal=?').get(principal);
    const involved=sql('SELECT 1 FROM group_members230 WHERE principal=? UNION SELECT 1 FROM group_requests230 WHERE principal=?').get(principal,principal);
    if(!old&&!involved){check(rewrap===undefined,'GROUP_IDENTITY_MIGRATION_REQUIRED',409);return;}
    check(verified,'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
    const identity=rewrap?.identity;
    const sealOk=(value,max)=>typeof value==='string'&&value.length<=max&&/^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22,}$/.test(value);
    if(old){
      check(identity&&identity.publicKey===old.public_key&&identity.previous===old.sealed_private&&identity.sealedPrivate!==old.sealed_private&&sealOk(identity.sealedPrivate,4096),'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
      sql('UPDATE group_identities230 SET sealed_private=? WHERE principal=?').run(identity.sealedPrivate,principal);
    }else check(identity===undefined,'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
    const draftRows=sql(`SELECT d.*,m.principal FROM group_drafts230 d JOIN group_members230 m ON m.id=d.member_id
      JOIN groups230 g ON g.id=d.group_id WHERE m.principal=? AND m.active=1 AND m.history_floor=d.floor AND g.state='active'`).all(principal);
    const drafts=rewrap?.drafts||[];
    check(Array.isArray(drafts)&&drafts.length<=1000&&new Set(drafts.map(d=>d?.id)).size===drafts.length,'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
    for(const r of draftRows){
      const g=findGroup(r.group_id);if(banned(g,{aliases:[principal]}))continue;
      check(drafts.some(d=>d.id===r.group_id),'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
    }
    for(const d of drafts){
      const g=findGroup(d.id),m=member(g.id,principal),oldDraft=draftRows.find(r=>r.group_id===g.id);
      check(m&&m.history_floor===d.floor&&!banned(g,{aliases:[principal]})&&Number.isSafeInteger(d.revision)&&d.revision>0&&typeof d.writer==='string'&&/^[a-zA-Z0-9-]{1,64}$/.test(d.writer),'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
      check(oldDraft?(d.previous?.revision===oldDraft.revision&&d.previous.writer===oldDraft.writer&&d.previous.sealed===oldDraft.sealed&&(d.revision>oldDraft.revision||d.revision===oldDraft.revision&&d.writer>=oldDraft.writer)):d.previous===null,'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
      check(d.sealed===null||sealOk(d.sealed,65556)&&d.sealed!==oldDraft?.sealed,'GROUP_IDENTITY_MIGRATION_REQUIRED',409);
      sql('INSERT OR REPLACE INTO group_drafts230 VALUES(?,?,?,?,?,?)').run(g.id,m.id,m.history_floor,d.sealed,d.revision,d.writer);
    }
    const memberships=sql('SELECT m.*,g.state FROM group_members230 m JOIN groups230 g ON g.id=m.group_id WHERE m.principal=? AND m.guest=1').all(principal);
    sql("UPDATE group_members230 SET guest=0,role_id='guest' WHERE principal=? AND guest=1").run(principal);
    // Keep requests governed by their ordinary admission checks, do not approve them.
    sql('UPDATE group_requests230 SET guest=0 WHERE principal=? AND guest=1').run(principal);
    for(const m of memberships)if(m.active&&m.state==='active'){
      const g=findGroup(m.group_id);touch(g,true);audit(g,m,'identity_upgrade',m.id);
    }
  }
  function guestGroupCount(p){return sql("SELECT count(*) n FROM group_members230 m JOIN groups230 g ON g.id=m.group_id WHERE m.principal=? AND m.active=1 AND g.state='active'").get(p).n;}
  function hasGroupIdentity(p){return !!sql('SELECT 1 FROM group_identities230 WHERE principal=? UNION SELECT 1 FROM group_members230 WHERE principal=? UNION SELECT 1 FROM group_requests230 WHERE principal=?').get(p,p,p);}
  return {authorizeRoomForward,groupActivity,upgradeGuest,guestGroupCount,hasGroupIdentity,tickScheduled:messaging.tickScheduled,close:()=>{clearInterval(purge);messaging.close();}};
}
module.exports={ensureGroups230,installGroups230,ADMIN_RIGHTS,MEMBER_RIGHTS,DEFAULT_RIGHTS,LIMIT};
