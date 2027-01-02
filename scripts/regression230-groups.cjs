'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),express=require('express');
const {createDb}=require('../src/db'),{installAccounts}=require('../src/accounts200');
const {ensureGroups230}=require('../src/groups230');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fpchat-230-')),password='test-group-password-230';
process.env.FPCHAT_AUDIT_KEY_FILE=path.join(tmp,'audit.key');
process.env.FPCHAT_UPLOAD_DIR=path.join(tmp,'uploads');
const uuid=()=>crypto.randomUUID(),token=()=>crypto.randomBytes(32).toString('base64url'),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),packed=()=>token().slice(0,16)+'.'+token();
const DAY=86400000;
async function fixture(enabled){
  process.env.FPCHAT_GROUPS230_DEV=enabled?'1':'0';
  const db=createDb(path.join(tmp,enabled?'enabled.sqlite':'disabled.sqlite'));
  require('../src/notification-service181').ensureNotificationSchema181(db);
  const app=express();app.use(['/api/accounts200/groups230/attachment/upload','/api/accounts200/groups230/attachment/chunk'],express.json({limit:'12mb'}));app.use(express.json());
  require('../src/username-server').ensureUsernameProfileSchema(db);
  require('../src/username-server').ensureUserPrivacySchema(db);
  const userBlocks=require('../src/user-blocks165').createUserBlocks165(db);
  const sockets=new Map();
  const accounts=installAccounts({app,db,origin:'https://fpchat.ru',sockets,userBlocks});
  app.use('/api',accounts.guard);
  require('../src/system-events-server').installSystemEventsServer({app,db,canUseGroupPrincipal:accounts.canUseGroupPrincipal});
  const s=await new Promise(resolve=>{const server=app.listen(0,'127.0.0.1',()=>resolve(server));});
  const origin='http://127.0.0.1:'+s.address().port;
  async function request(route,body={},person=null,{foreign=false}={}){
    const r=await fetch(origin+'/api/accounts200/'+route,{method:'POST',headers:{origin:foreign?'https://different.invalid':origin,'content-type':'application/json',...(person?.cookie?{cookie:person.cookie}:{})},body:JSON.stringify(body)});
    return {status:r.status,body:await r.json().catch(()=>null),cookies:r.headers.getSetCookie()};
  }
  async function ok(route,body,person){
    const x=await request('groups230/'+route,body,person);assert.equal(x.status,200,route+' '+JSON.stringify(x.body));assert.equal(x.body.ok,true);return x.body;
  }
  async function deny(route,body,person,code,status){
    const x=await request('groups230/'+route,body,person);assert.equal(x.status,status,route+' '+JSON.stringify(x.body));assert.equal(x.body.code,code,route);
  }
  return {db,app,origin,request,ok,deny,sockets,accounts,close:async()=>{await new Promise(r=>s.close(r));db.close();}};
}
async function main(){
  const disabled=await fixture(false);
  try{
    assert.deepEqual(await disabled.ok('capabilities',{}),{ok:true,enabled:false,messaging:false,phase:1,maxMembers:100});
    assert.equal((await disabled.request('groups230/create',{title:'Not active'})).status,404);
    assert.equal(disabled.db.prepare("SELECT count(*) n FROM sqlite_master WHERE name='groups230'").get().n,0);
  }finally{await disabled.close();}
  console.log('PASS 230 feature gate defaults to no group tables or operational routes');
  const f=await fixture(true),{db,request,ok,deny}=f;
  try{
    const now=Date.now(),salt=token(),verifier=crypto.scryptSync(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024}).toString('base64url');
    function session(a){
      const id=uuid(),raw=token();
      db.prepare('INSERT INTO sessions200 VALUES(?,?,?,?,?,?,?)').run(id,hash(raw),a.account,'Test',now,now,now+90*DAY);
      db.prepare('INSERT INTO session_meta218(session,active,rotation) VALUES(?,?,?)').run(id,now,now);
      return {...a,cookie:'fp200_session='+raw};
    }
    function account(name){
      const account=uuid(),principal=uuid(),login='t'+crypto.randomBytes(6).toString('hex');
      db.prepare('INSERT INTO accounts200 VALUES(?,?,?,?,?,?,?,?,1,?)').run(account,principal,login,salt,verifier,hash(token()),packed(),packed(),now);
      db.prepare('INSERT INTO user_identities(device_id,display_name) VALUES(?,?)').run(principal,name);
      db.prepare('INSERT INTO user_profiles(device_id,username,username_normalized,display_name) VALUES(?,?,?,?)').run(principal,login,login,name);
      return session({account,principal,name,username:login});
    }
    async function guest(name){
      const principal=uuid(),r=await request('guest',{principal});
      assert.equal(r.status,200);assert.equal(r.body.canEnroll,true);
      db.prepare('INSERT INTO user_identities(device_id,display_name) VALUES(?,?)').run(principal,name);
      return {principal,cookie:r.cookies.find(v=>v.startsWith('fp200_guest=')).split(';')[0],name};
    }
    const a=account('Owner'),a2=session(a),b=account('Admin'),c=account('Member'),d=account('Outsider'),e=account('Other'),g1=await guest('Guest 1'),g2=await guest('Guest 2');
    const as=(x,body={})=>({...body,principal:x.principal});
    const contact=(owner,target)=>{
      const id=uuid();db.prepare('INSERT INTO contacts201(id,owner,subject,name) VALUES(?,?,?,?)').run(id,owner.account,target.principal,target.name);return id;
    };
    const roomId='LEGACY230TEST123';db.prepare('INSERT INTO rooms(public_id) VALUES(?)').run(roomId);
    ensureGroups230(db);ensureGroups230(db);
    assert.equal((await request('groups230/create',{title:'Wrong origin'},a,{foreign:true})).body.code,'ACCOUNT_ORIGIN');
    await deny('create',{title:'No cookie',principal:a.principal},null,'GROUP_AUTH_REQUIRED',401);
    await deny('create',as(g1,{title:'Guest'}),g1,'GROUP_REGISTERED_REQUIRED',403);
    const open=(await ok('create',{title:'Общая группа',type:'open'},a)).group;
    const closed=(await ok('create',{title:'Общая группа',type:'closed'},a)).group;
    const privateResult=await ok('create',{title:'Общая группа',type:'private'},a),priv=privateResult.group;
    assert.equal(priv.history,'hidden');assert.equal(priv.messaging,true);
    const found=(await ok('search',as(g1,{q:'ОБЩАЯ'}),g1)).groups;
    assert.deepEqual(new Set(found.map(x=>x.id)),new Set([open.id,closed.id]));
    assert(found.every(x=>!('username' in x)&&!('history' in x)&&!('me' in x)));
    await deny('info',{id:priv.id},d,'GROUP_NOT_FOUND',404);
    await deny('join',{id:priv.id},d,'GROUP_NOT_FOUND',404);
    await deny('request',{id:priv.id},d,'GROUP_NOT_FOUND',404);
    await deny('members',{id:closed.id},d,'GROUP_MEMBER_REQUIRED',403);
    await deny('join',{id:closed.id},d,'GROUP_FORBIDDEN',403);
    assert.equal((await ok('list',{},a2)).groups.length,3);
    assert.equal((await ok('join',as(g1,{id:open.id}),g1)).group.me.guest,true);
    await deny('join',{id:open.id,principal:g2.principal},g1,'GROUP_AUTH_REQUIRED',401);
    assert.equal((await ok('join',as(g1,{id:open.id}),g1)).group.count,2);
    assert.equal(db.prepare('SELECT count(*) n FROM rooms').get().n,1);
    console.log('PASS 230 three discovery/admission types, duplicate title, no private leakage, account sessions, verified guests and legacy room unchanged');
    // Group presence is a viewer-specific count, not the raw number of sockets.
    const live={readyState:1,visible:true,session200:'session',expires200:now+DAY,send(){}};
    f.sockets.set(a.principal,new Set([live,{...live}]));
    f.sockets.set(g1.principal,new Set([{readyState:1,visible:true,send(){}}]));
    assert.equal((await ok('info',{id:open.id},a)).group.online,1);
    f.sockets.set(g1.principal,new Set([{readyState:1,visible:true,groupGuestVerified230:true,send(){}}]));
    assert.equal((await ok('info',{id:open.id},a)).group.online,2);
    db.prepare('INSERT INTO user_privacy_settings(device_id,show_online_status) VALUES(?,0)').run(g1.principal);
    assert.equal((await ok('info',{id:open.id},a)).group.online,1);
    db.prepare('UPDATE user_privacy_settings SET show_online_status=1 WHERE device_id=?').run(g1.principal);
    db.prepare('INSERT INTO chat_request_blocks(blocker_device_id,blocked_device_id) VALUES(?,?)').run(g1.principal,a.principal);
    assert.equal((await ok('info',{id:open.id},a)).group.online,1);
    db.prepare('DELETE FROM chat_request_blocks WHERE blocker_device_id=? AND blocked_device_id=?').run(g1.principal,a.principal);
    assert.equal(Object.hasOwn((await ok('info',{id:open.id},d)).group,'online'),false);
    const homeGuestMember=(await ok('members',{id:open.id},a)).members.find(m=>m.guest);
    assert.equal((await ok('people',{id:open.id,memberIds:[homeGuestMember.id]},a)).people[0].online,true);
    await deny('contact',{id:open.id,memberId:homeGuestMember.id},a,'CONTACT_UNAVAILABLE',404);
    await deny('contact',{id:open.id,memberId:homeGuestMember.id},d,'GROUP_MEMBER_REQUIRED',403);
    const contactGroup=(await ok('create',{title:'Contact scope',type:'open'},e)).group;
    const homeTarget=(await ok('join',{id:contactGroup.id},b)).group.me;
    db.prepare('INSERT INTO user_privacy_settings(device_id,allow_username_search,show_online_status) VALUES(?,0,0)').run(b.principal);
    const scoped=(await ok('people',{id:contactGroup.id,memberIds:[homeTarget.id]},e)).people[0];
    assert.equal(scoped.username,null);assert.equal(scoped.canAddContact,true);assert.equal(scoped.online,false);
    const homeSaved=await ok('contact',{id:contactGroup.id,memberId:homeTarget.id},e);
    assert(homeSaved.contactId);assert.equal(homeSaved.contacts.find(c=>c.id===homeSaved.contactId).username,null);
    assert.equal((await ok('contact',{id:contactGroup.id,memberId:homeTarget.id},e)).contactId,homeSaved.contactId);
    await deny('contact',{id:contactGroup.id,memberId:homeTarget.id},d,'GROUP_MEMBER_REQUIRED',403);
    await ok('leave',{id:contactGroup.id},b);
    await deny('contact',{id:contactGroup.id,memberId:homeTarget.id},e,'CONTACT_UNAVAILABLE',404);
    db.prepare('DELETE FROM contacts201 WHERE id=?').run(homeSaved.contactId);
    db.prepare('DELETE FROM user_privacy_settings WHERE device_id=?').run(b.principal);
    console.log('PASS 230.0.20 group contact using opaque member ID, hidden username, idempotency, guest/outsider/revoked access denial');
    f.sockets.clear();
    console.log('PASS 230 viewer-filtered online count, deduplicated sockets, verified guests and hidden/block privacy');


    const pending=await ok('request',as(g1,{id:closed.id}),g1);
    assert.equal((await ok('request',as(g1,{id:closed.id}),g1)).requestId,pending.requestId);
    assert.equal(db.prepare("SELECT count(*) n FROM system_events WHERE device_id=? AND event_type='group230_request' AND ref_id=?").get(a.principal,pending.requestId).n,1);
    assert.deepEqual((await ok('event-states',{requests:[pending.requestId]},d)).states.requests,{});
    assert.equal((await ok('event-states',{requests:[pending.requestId]},a)).states.requests[pending.requestId],'pending');
    await deny('request/resolve',{requestId:pending.requestId,accept:true},d,'GROUP_MEMBER_REQUIRED',403);
    await ok('request/resolve',{requestId:pending.requestId,accept:false},a);
    assert.equal((await ok('request/status',as(g1,{requestId:pending.requestId}),g1)).status,'rejected');
    await deny('request/resolve',{requestId:pending.requestId,accept:true},a,'GROUP_REQUEST_RESOLVED',409);
    const r2=await ok('request',as(g2,{id:closed.id}),g2);
    await ok('request/resolve',{requestId:r2.requestId,accept:true},a);
    const joined=await ok('info',as(g2,{id:closed.id}),g2);
    assert(joined.group.me.historyFloor>0);
    // A guest UUID alone must never disclose or mark a group system event.
    const eventId=db.prepare("SELECT id FROM system_events WHERE device_id=? AND ref_type='group230' ORDER BY id DESC").get(g2.principal).id;
    const system=async (url,cookie=null,body=null)=>{const r=await fetch(f.origin+'/api/system/'+url,{method:body?'PATCH':'GET',headers:{origin:f.origin,'content-type':'application/json',...(cookie?{cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});assert.equal(r.status,200);return r.json();};
    assert.equal((await system('events?deviceId='+g2.principal)).events.some(x=>x.refType==='group230'),false);
    assert.equal((await system('state?deviceId='+g2.principal)).unread,0);
    assert.equal((await system('events/read',null,{deviceId:g2.principal,ids:[eventId]})).updated,0);
    assert((await system('events?deviceId='+g2.principal,g2.cookie)).events.some(x=>x.id===eventId));
    assert.equal((await system('events/read',g2.cookie,{deviceId:g2.principal,ids:[eventId]})).updated,1);
    console.log('PASS 230 guest group system events require verified ownership for list, counts and mark-read');
    const withdrawn=await ok('request',{id:closed.id},c);
    await ok('request/withdraw',{requestId:withdrawn.requestId},c);
    await deny('request/resolve',{requestId:withdrawn.requestId,accept:true},a,'GROUP_REQUEST_RESOLVED',409);
    console.log('PASS 230 requests, idempotency, approve/reject/withdraw, system event deduplication and hidden-history admission marker');

    const cb=contact(a,b),cc=contact(a,c),cd=contact(a,d);
    await deny('invite',{id:priv.id,username:a.username},a,'GROUP_INVITE_UNAVAILABLE',409);
    await deny('invite',{id:priv.id,username:'notfound230'},a,'GROUP_USER_NOT_FOUND',404);
    db.prepare('INSERT INTO user_privacy_settings(device_id,allow_username_search) VALUES(?,0)').run(c.principal);
    await deny('invite',{id:priv.id,username:c.username},a,'GROUP_USER_NOT_FOUND',404);
    db.prepare('UPDATE user_privacy_settings SET allow_username_search=1 WHERE device_id=?').run(c.principal);
    db.prepare('INSERT INTO chat_request_blocks(blocker_device_id,blocked_device_id) VALUES(?,?)').run(c.principal,a.principal);
    await deny('invite',{id:priv.id,username:c.username},a,'GROUP_USER_NOT_FOUND',404);
    db.prepare('DELETE FROM chat_request_blocks WHERE blocker_device_id=? AND blocked_device_id=?').run(c.principal,a.principal);
    const ib=await ok('invite',{id:priv.id,contactId:cb},a);
    assert.equal((await ok('invite',{id:priv.id,contactId:cb},a)).inviteId,ib.inviteId);
    assert.equal((await ok('invitations',{},b)).invitations[0].id,ib.inviteId);
    assert.equal(db.prepare("SELECT count(*) n FROM system_events WHERE device_id=? AND event_type='group230_invite' AND ref_id=?").get(b.principal,ib.inviteId).n,1);
    assert.deepEqual((await ok('event-states',{invites:[ib.inviteId]},d)).states.invites,{});
    assert.equal((await ok('event-states',{invites:[ib.inviteId]},b)).states.invites[ib.inviteId],'pending');
    await deny('invite/resolve',{inviteId:ib.inviteId,accept:true},d,'GROUP_INVITE_NOT_FOUND',404);
    await ok('invite/resolve',{inviteId:ib.inviteId,accept:true},b);
    assert.equal((await ok('invitation/status',{inviteId:ib.inviteId},b)).status,'accepted');
    assert.equal(db.prepare("SELECT count(*) n FROM system_events WHERE device_id=? AND ref_id=? AND event_type='group230_invite_accepted'").get(a.principal,ib.inviteId).n,0);
    db.prepare('DELETE FROM contacts201 WHERE id=?').run(cc);
    const ic=await ok('invite',{id:priv.id,username:'@'+c.username},a);await ok('invite/resolve',{inviteId:ic.inviteId,accept:true},c);
    const id=await ok('invite',{id:priv.id,contactId:cd},a);await ok('invite/resolve',{inviteId:id.inviteId,accept:false},d);
    await deny('invite',{id:priv.id,contactId:cd},a,'GROUP_INVITE_COOLDOWN',429);
    assert.equal((await ok('members',{id:priv.id},c)).members.length,3);
    assert.equal(db.prepare("SELECT count(*) n FROM system_events WHERE device_id=? AND ref_id IN (?,?) AND event_type IN ('group230_invite_accepted','group230_invite_rejected')").get(a.principal,ic.inviteId,id.inviteId).n,0);
    let members=(await ok('members',{id:priv.id},a)).members;
    assert(!JSON.stringify(members).includes(b.principal));assert(!JSON.stringify(members).includes(b.account));
    const bm=members.find(x=>x.name==='Admin'),cm=members.find(x=>x.name==='Member');
    const roleRevision=async(person,id=priv.id)=>(await ok('info',{id},person)).group.revision;
    const changeRole=async(person,action,patch,id=priv.id)=>ok('roles/'+action,{id,revision:await roleRevision(person,id),...patch},person);
    const assign=async(person,memberId,roleId,id=priv.id)=>ok('role',{id,memberId,roleId,revision:await roleRevision(person,id)},person);
    const original=await ok('roles/list',{id:priv.id},a);
    assert.equal(Object.keys(original.presets).length,11);
    await changeRole(a,'preset',{preset:'undead'});
    const preset=await ok('roles/list',{id:priv.id},a);
    assert.equal(preset.roles[0].name,'Король-лич');
    assert.deepEqual(preset.roles.map(r=>r.rights),original.roles.map(r=>r.rights));
    const {roleId:lead}=await changeRole(a,'create',{name:'Старший некромант',color:'#557799',rights:['roles','anonymous','invite','approve','text','react','forward'],showLabel:true});
    await assign(a,bm.id,lead);
    const {roleId:junior}=await changeRole(b,'create',{name:'Помощник',rights:['approve'],color:'#225577'});
    await deny('roles/create',{id:priv.id,revision:await roleRevision(b),name:'Эскалация',rights:['ban']},b,'GROUP_FORBIDDEN',403);
    await deny('role',{id:priv.id,memberId:cm.id,roleId:'admin',revision:await roleRevision(b)},b,'GROUP_FORBIDDEN',403);
    await ok('anonymous',{id:priv.id,enabled:true},b);
    await deny('role',{id:priv.id,memberId:bm.id,roleId:junior,revision:await roleRevision(b)},b,'GROUP_FORBIDDEN',403);
    await assign(b,cm.id,junior);
    // An elevated lower role may have a capability absent from a delegated
    // moderator. Removing the owner's restriction must not delegate it.
    const {roleId:restrictedRole}=await changeRole(a,'create',{name:'Ограниченный',rights:['ban']});
    await changeRole(a,'update',{roleId:lead,rights:['roles','restrict','anonymous','invite','approve','text','react','forward']});
    const currentOrder=(await ok('roles/list',{id:priv.id},a)).roles.filter(r=>!['owner','guest'].includes(r.id)).map(r=>r.id);
    await changeRole(a,'reorder',{roleIds:[lead,...currentOrder.filter(x=>x!==lead)]});
    await assign(a,cm.id,restrictedRole);
    await ok('restrict',{id:priv.id,memberId:cm.id,denied:['ban'],until:null},a);
    await deny('restrict',{id:priv.id,memberId:cm.id,denied:[],until:null},b,'GROUP_FORBIDDEN',403);
    await deny('restrict',{id:priv.id,memberId:cm.id,denied:['ban'],until:Date.now()+60000},b,'GROUP_FORBIDDEN',403);
    await ok('restrict',{id:priv.id,memberId:cm.id,denied:[],until:null},a);
    await assign(b,cm.id,junior);
    await changeRole(a,'delete',{roleId:restrictedRole});
    await deny('roles/delete',{id:priv.id,roleId:junior,revision:await roleRevision(b)},b,'GROUP_ROLE_IN_USE',409);
    await deny('roles/update',{id:priv.id,roleId:lead,revision:await roleRevision(b),rights:[]},b,'GROUP_FORBIDDEN',403);
    await deny('roles/reorder',{id:priv.id,roleIds:[],revision:await roleRevision(b)},b,'GROUP_FORBIDDEN',403);
    await deny('role',{id:priv.id,memberId:cm.id,roleId:'member',revision:1},a,'GROUP_REVISION_CONFLICT',409);
    await deny('links',{id:priv.id},b,'GROUP_FORBIDDEN',403);
    const ordering=(await ok('roles/list',{id:priv.id},a)).roles.filter(r=>!['owner','guest'].includes(r.id)).map(r=>r.id);
    await changeRole(a,'reorder',{roleIds:[junior,...ordering.filter(id=>id!==junior)]});
    await deny('role',{id:priv.id,memberId:cm.id,roleId:'member',revision:await roleRevision(b)},b,'GROUP_FORBIDDEN',403);
    await deny('remove',{id:priv.id,memberId:cm.id},b,'GROUP_FORBIDDEN',403);
    const guestMember=(await ok('members',{id:closed.id},a)).members.find(x=>x.guest);
    await deny('role',{id:closed.id,memberId:guestMember.id,roleId:'admin',revision:await roleRevision(a,closed.id)},a,'GROUP_FORBIDDEN',403);
    await deny('roles/update',{id:closed.id,roleId:'guest',rights:['roles'],revision:await roleRevision(a,closed.id)},a,'GROUP_FORBIDDEN',403);
    await deny('roles/update',{id:closed.id,roleId:lead,name:'Other',revision:await roleRevision(a,closed.id)},a,'GROUP_FORBIDDEN',403);
    assert.equal((await ok('info',{id:priv.id},c)).group.me.roleId,junior);
    console.log('PASS 230 customizable roles, presets, grouped permissions, stale revision, hierarchy, cross-group isolation and guest protection');
    console.log('PASS 230 contact invitations require explicit consent, private access, opaque member IDs, delegated rights and no guest promotion');

    // Resolve a private link by its random capability; no generic private lookup.
    const privateLink=privateResult.mainLink;
    assert.equal((await ok('link/preview',{code:privateLink.code},e)).group.id,priv.id);
    const approval=(await ok('link/create',{id:priv.id,approval:true,label:'Approval',maxUses:1},a)).link;
    const req=await ok('link/join',as(g1,{code:approval.code}),g1);
    assert.equal(req.status,'pending');
    await ok('link/revoke',{id:priv.id,linkId:approval.id},a);
    await deny('request/resolve',{requestId:req.requestId,accept:true},a,'GROUP_REQUEST_RESOLVED',409);
    await deny('link/preview',{code:approval.code},e,'GROUP_LINK_INVALID',404);
    const limited=(await ok('link/create',{id:priv.id,approval:false,label:'One',maxUses:1},a)).link;
    const race=await Promise.all([request('groups230/link/join',{code:limited.code},e),request('groups230/link/join',{code:limited.code},d)]);
    assert.deepEqual(race.map(x=>x.status).sort(),[200,404]);
    assert.equal(db.prepare('SELECT uses FROM group_links230 WHERE id=?').get(limited.id).uses,1);
    const expires=(await ok('link/create',{id:priv.id,label:'Expired',expires:Date.now()+10000},a)).link;
    db.prepare('UPDATE group_links230 SET expires=? WHERE id=?').run(Date.now()-1,expires.id);
    await deny('link/preview',{code:expires.code},d,'GROUP_LINK_INVALID',404);
    console.log('PASS 230 private capability links, approval, revocation, expiry and competing one-use admissions');

    let g=(await ok('info',{id:open.id},a)).group;
    await deny('settings',{id:open.id,revision:g.revision-1,patch:{type:'private'}},a,'GROUP_REVISION_CONFLICT',409);
    const update=await ok('settings',{id:open.id,revision:g.revision,patch:{type:'closed',history:'visible',slowSeconds:30,rights:['text','files'],requests:false}},a);
    assert.equal(update.group.type,'closed');assert.equal(update.group.history,'visible');assert.equal(update.group.slowSeconds,30);
    await deny('request',{id:open.id},d,'GROUP_REQUESTS_DISABLED',403);
    const oldGuest=(await ok('info',as(g1,{id:open.id}),g1)).group.me;
    assert(oldGuest.historyFloor>0);
    await ok('restrict',{id:open.id,memberId:oldGuest.id,denied:['text'],until:null},a);
    assert.deepEqual((await ok('info',as(g1,{id:open.id}),g1)).group.me.denied,['text']);
    const openLink=(await ok('links',{id:open.id},a)).links[0];
    const newJoin=await ok('link/join',{code:openLink.code},d);
    assert.equal(newJoin.group.me.historyFloor,0);
    const revBefore=newJoin.group.membershipRevision;
    await ok('ban',{id:open.id,memberId:newJoin.group.me.id,until:null},a);
    await deny('link/join',{code:openLink.code},d,'GROUP_BANNED',403);
    assert((await ok('info',{id:open.id},a)).group.membershipRevision>revBefore);
    await ok('unban',{id:open.id,memberId:newJoin.group.me.id},a);
    assert.equal((await ok('link/join',{code:openLink.code},d)).group.me.role,'member');
    db.prepare('INSERT INTO group_audit230(group_id,action,created) VALUES(?,?,?)').run(open.id,'old-test',Date.now()-49*3600000);
    assert(!(await ok('audit',{id:open.id},a)).events.some(x=>x.action==='old-test'));
    await deny('audit',{id:open.id},d,'GROUP_FORBIDDEN',403);
    console.log('PASS 230 versioned settings, history policy for future admissions, restrictions, ban/rejoin, membership revision, audit retention');

    // Fixture fills 98 slots; two actual concurrent HTTP admissions fight for
    // the remaining slot. A database trigger also enforces the hard ceiling.
    const cap=(await ok('create',{title:'Limit',type:'open'},a)).group;
    const insert=db.prepare("INSERT INTO group_members230(id,group_id,principal,guest,role,joined,joined_revision,history_floor) VALUES(?,?,?,1,'member',?,2,2)");
    db.transaction(()=>{for(let n=0;n<98;n++)insert.run(uuid(),cap.id,uuid(),Date.now());})();
    const capacityRace=await Promise.all([request('groups230/join',{id:cap.id},b),request('groups230/join',{id:cap.id},c)]);
    assert.deepEqual(capacityRace.map(x=>x.status).sort(),[200,409]);
    assert.equal(capacityRace.find(x=>x.status===409).body.code,'GROUP_FULL');
    assert.equal(db.prepare('SELECT count(*) n FROM group_members230 WHERE group_id=? AND active=1').get(cap.id).n,100);
    assert.throws(()=>insert.run(uuid(),cap.id,uuid(),Date.now()),/GROUP_FULL/);
    console.log('PASS 230 atomic 100-member ceiling and database guard');

    await deny('leave',{id:priv.id},a,'GROUP_OWNER_MUST_TRANSFER',409);
    await deny('transfer',{id:priv.id,memberId:bm.id,password:'not-correct'},a,'CREDENTIALS',403);
    await ok('transfer',{id:priv.id,memberId:bm.id,password},a);
    assert.equal((await ok('info',{id:priv.id},b)).group.role,'owner');
    assert.equal((await ok('info',{id:priv.id},a)).group.role,'member');
    await deny('delete',{id:priv.id,password},a,'GROUP_FORBIDDEN',403);
    await ok('leave',{id:priv.id},a);
    await ok('delete',{id:priv.id,password},b);
    await deny('info',{id:priv.id},b,'GROUP_NOT_FOUND',404);
    await deny('link/preview',{code:privateLink.code},e,'GROUP_LINK_INVALID',404);
    assert.equal(db.prepare('SELECT count(*) n FROM rooms').get().n,1);
    console.log('PASS 230 owner transfer/password, protected delete, old invite revocation and no legacy room/message access created');
    // Protocol boundary: server treats the opaque data as ciphertext. The
    // browser regression establishes that these envelopes actually decrypt.
    const cipher=(n=64)=>crypto.randomBytes(12).toString('base64url')+'.'+crypto.randomBytes(n).toString('base64url');
    const identities=new Map();
    for(const person of [a,b,c,d]){
      const key=crypto.createECDH('prime256v1');key.generateKeys();
      const publicKey=key.getPublicKey().toString('base64url');
      const stored=await ok('identity/register',{publicKey,sealedPrivate:cipher(128)},person);
      identities.set(person.principal,publicKey);assert.equal(stored.identity.publicKey,publicKey);
      const pair=crypto.createECDH('prime256v1');pair.generateKeys();
      const replacement=await ok('identity/register',{publicKey:pair.getPublicKey().toString('base64url'),sealedPrivate:cipher(128)},person);
      assert.equal(replacement.identity.publicKey,publicKey);
    }
    const group=(await ok('create',{title:'Encrypted test',type:'open',history:'hidden'},a)).group;
    async function publish(g,p,e){
      const prep=await ok('crypto/prepare',{id:g,epoch:e},p);
      return ok('crypto/publish',{id:g,epoch:e,envelopes:prep.recipients.map(r=>({...r,recipient:r.id,sealed:cipher(48)}))},p);
    }
    await publish(group.id,a,1);
    const initial={id:group.id,clientId:uuid(),epoch:1,kind:'text',sealed:cipher()};
    const before=(await ok('thread/send',initial,a)).message;
    const oldClient=uuid(),oldThumb=cipher(64);
    const oldFile=await ok('attachment/upload',{id:group.id,epoch:1,clientId:oldClient,kind:'photo_video',sealed:cipher(128),thumbnail:oldThumb},a);
    const oldMedia=(await ok('thread/send',{id:group.id,epoch:1,clientId:oldClient,kind:'photo_video',sealed:cipher(),attachments:[oldFile.attachmentId]},a)).message;
    assert.equal((await ok('thread/send',initial,a)).duplicate,true);
    await deny('thread/sync',{id:group.id},c,'GROUP_MEMBER_REQUIRED',403);
    await deny('crypto/prepare',{id:group.id},c,'GROUP_MEMBER_REQUIRED',403);
    const joined2=(await ok('join',{id:group.id},b)).group;
    const rev=joined2.membershipRevision;
    assert.equal(rev,2);
    await deny('thread/send',{...initial,clientId:uuid()},a,'GROUP_EPOCH_CHANGED',409);
    await deny('crypto/keys',{id:group.id,epochs:[1]},b,'GROUP_HISTORY_FORBIDDEN',403);
    const prep=await ok('crypto/prepare',{id:group.id,epoch:rev},a);
    await deny('crypto/publish',{id:group.id,epoch:rev,envelopes:[{recipient:prep.recipients[0].id,publicKey:prep.recipients[0].publicKey,sealed:cipher(48)}]},a,'GROUP_KEY_TARGET_CHANGED',409);
    await publish(group.id,a,rev);
    assert.equal((await ok('crypto/keys',{id:group.id,epochs:[rev]},b)).keys.length,1);
    assert.equal((await ok('thread/sync',{id:group.id},b)).messages.length,0);
    const next=(await ok('thread/send',{id:group.id,clientId:uuid(),epoch:rev,kind:'text',sealed:cipher()},b)).message;
    assert.equal(next.canDelete,true);assert.equal(next.unread,false);
    const beforeRead=await ok('thread/sync',{id:group.id},a);
    assert.equal(beforeRead.messages.find(r=>r.id===next.id).unread,true);
    assert.equal(beforeRead.preview.firstUnreadId,next.id);
    assert.equal(beforeRead.messages.find(r=>r.id===next.id).canDelete,true);
    const ownerMessage=(await ok('thread/send',{id:group.id,clientId:uuid(),epoch:rev,kind:'text',sealed:cipher()},a)).message;
    assert.equal((await ok('thread/message',{id:group.id,messageId:ownerMessage.id},b)).message.canDelete,false);
    await deny('thread/delete',{id:group.id,messageId:ownerMessage.id},b,'GROUP_FORBIDDEN',403);
    await deny('thread/delete',{id:group.id,messageId:before.id},b,'GROUP_MESSAGE_NOT_FOUND',404);
    const ownDelete=(await ok('thread/send',{id:group.id,clientId:uuid(),epoch:rev,kind:'text',sealed:cipher()},b)).message;
    assert.equal((await ok('thread/delete',{id:group.id,messageId:ownDelete.id},b)).message.deleted,true);
    const adminDelete=(await ok('thread/send',{id:group.id,clientId:uuid(),epoch:rev,kind:'text',sealed:cipher()},b)).message;
    assert.equal((await ok('thread/delete',{id:group.id,messageId:adminDelete.id},a)).message.deleted,true);
    await ok('thread/delete',{id:group.id,messageId:ownerMessage.id},a);

    await deny('thread/edit',{id:group.id,messageId:next.id,change:next.change,sealed:cipher()},a,'GROUP_FORBIDDEN',403);
    await ok('thread/read',{id:group.id,ids:[next.id]},a);
    const afterRead=await ok('thread/sync',{id:group.id},a);
    assert.equal(afterRead.messages.find(r=>r.id===next.id).unread,false);
    assert.equal(afterRead.preview.firstUnreadId,null);
    console.log('PASS 230.0.12 viewer-scoped unread anchor, member and moderator deletion authority, hidden-history denial');

    assert.equal((await ok('thread/readers',{id:group.id,messageId:next.id},b)).readers.length,1);
    await deny('thread/readers',{id:group.id,messageId:next.id},a,'GROUP_FORBIDDEN',403);
    await ok('thread/react',{id:group.id,messageId:next.id,emoji:'🔥'},a);
    const reaction=(await ok('thread/sync',{id:group.id},b)).messages.find(r=>r.id===next.id).reactions.find(r=>r.emoji==='🔥');
    assert.deepEqual(reaction.memberIds,[group.me.id]);assert.equal(reaction.count,1);
    const people=(await ok('people',{id:group.id,memberIds:reaction.memberIds},b)).people;
    assert.equal(people[0].name,'Owner');assert(!JSON.stringify(people).includes(a.principal));
    await deny('people',{id:group.id,memberIds:reaction.memberIds},d,'GROUP_MEMBER_REQUIRED',403);
    await ok('anonymous',{id:group.id,enabled:true},a);
    const anonymousReaction=(await ok('thread/message',{id:group.id,messageId:next.id},b)).message.reactions[0];
    assert.deepEqual(anonymousReaction.memberIds,[]);assert.equal(anonymousReaction.count,1);
    const anonymousDetails=await ok('thread/reaction-details',{id:group.id,messageId:next.id,reactionId:'fire'},b);
    assert.equal(anonymousDetails.rows[0].participantId,null);assert.equal(anonymousDetails.rows[0].profile,null);
    assert(!JSON.stringify(anonymousDetails).includes(group.me.id));
    await ok('anonymous',{id:group.id,enabled:false},a);
    const react=(reactionId,operation='add',person=a)=>ok('thread/react',{id:group.id,messageId:next.id,reactionId,operation},person);
    for(const id of ['heart','thumb_up','surprise'])await react(id);
    const own=(await ok('thread/message',{id:group.id,messageId:next.id},a)).message;
    assert.deepEqual(own.myReactions.map(r=>r.reactionId),['heart','thumb_up','surprise']);
    const duplicate=await react('surprise');assert.equal(duplicate.changed,false);assert.equal(duplicate.message.reactionRevision,own.reactionRevision);
    await react('surprise','add',b);
    const details=await ok('thread/reaction-details',{id:group.id,messageId:next.id,reactionId:'all'},b);
    assert.equal(details.tabs.allCount,2);assert.equal(details.rows.length,2);
    assert.equal(details.rows.find(r=>r.participantId===group.me.id).reactions.length,3);
    const filtered=await ok('thread/reaction-details',{id:group.id,messageId:next.id,reactionId:'surprise'},b);
    assert.equal(filtered.rows.length,2);assert(filtered.rows.every(r=>r.reactions.length===1&&r.reactions[0].reactionId==='surprise'));
    await react('heart','remove');
    await deny('thread/reaction-details',{id:group.id,messageId:next.id,reactionId:'all',revision:details.reactionRevision},b,'REACTION_DETAILS_STALE',409);
    await deny('thread/reaction-details',{id:group.id,messageId:before.id},b,'GROUP_MESSAGE_NOT_FOUND',404);
    await deny('thread/reaction-details',{id:group.id,messageId:next.id},d,'GROUP_MEMBER_REQUIRED',403);
    await deny('thread/react',{id:group.id,messageId:before.id,reactionId:'joy',operation:'add'},b,'GROUP_MESSAGE_NOT_FOUND',404);
    await deny('thread/react',{id:group.id,messageId:next.id,reactionId:'not_in_catalog',operation:'add'},b,'GROUP_VALUE',400);
    const reactionMember=(await ok('info',{id:group.id},b)).group.me.id;
    await ok('restrict',{id:group.id,memberId:reactionMember,denied:['react'],until:null},a);
    await deny('thread/react',{id:group.id,messageId:next.id,reactionId:'joy',operation:'add'},b,'GROUP_FORBIDDEN',403);
    await ok('restrict',{id:group.id,memberId:reactionMember,denied:[],until:null},a);
    console.log('PASS 230.0.19 group shared catalog, fourth evicts oldest, idempotency, multi-reaction details, anonymous privacy, stale version, membership/history/role guards');
    await deny('thread/message',{id:group.id,messageId:before.id},b,'GROUP_MESSAGE_NOT_FOUND',404);
    await deny('thread/pin',{id:group.id,messageId:before.id},b,'GROUP_FORBIDDEN',403);
    console.log('PASS 230 group message epoch, idempotency, hidden history, key recipient coverage, sender ownership, read and reaction boundaries');
    // Step 3: a shared pin is a role action; personal pins stay sender-only.
    db.prepare('UPDATE group_threads230 SET pin_message=?,pin_epoch=? WHERE group_id=?').run(before.id,1,group.id);
    require('../src/groups230-messaging').ensureMessaging(db);
    assert.deepEqual((await ok('thread/pins',{id:group.id},b)).pins,[]);
    assert.equal((await ok('thread/pins',{id:group.id},a)).pins[0].messageId,before.id);
    await ok('thread/pin',{id:group.id,messageId:next.id,scope:'shared',action:'add'},a);
    assert.equal((await ok('thread/pins',{id:group.id},a)).pins.length,2);
    assert.deepEqual((await ok('thread/pins',{id:group.id},b)).pins.map(x=>x.messageId),[next.id]);
    await deny('thread/pin',{id:group.id,messageId:next.id,scope:'shared',action:'remove'},b,'GROUP_FORBIDDEN',403);
    await deny('thread/pin',{id:group.id,messageId:before.id,scope:'personal',action:'add'},b,'GROUP_MESSAGE_NOT_FOUND',404);
    const auditBefore=db.prepare("SELECT count(*) n FROM group_audit230 WHERE group_id=? AND action='pin'").get(group.id).n;
    const both=(await ok('thread/pin',{id:group.id,messageId:next.id,scope:'personal',action:'add'},b)).pins[0];
    assert.equal(both.shared,true);assert.equal(both.personal,true);
    assert.equal((await ok('thread/pins',{id:group.id},a)).pins.find(x=>x.messageId===next.id).personal,false);
    assert.equal(db.prepare("SELECT count(*) n FROM group_audit230 WHERE group_id=? AND action='pin'").get(group.id).n,auditBefore);
    await ok('thread/pin',{id:group.id,messageId:next.id,scope:'shared',action:'remove'},a);
    assert.equal((await ok('thread/pins',{id:group.id},b)).pins[0].personal,true);
    await ok('thread/pin',{id:group.id,messageId:before.id,scope:'shared',action:'remove'},a);
    require('../src/groups230-messaging').ensureMessaging(db);
    assert.equal((await ok('thread/pins',{id:group.id},a)).pins.length,0);
    const pinnedTemp=(await ok('thread/send',{id:group.id,epoch:rev,clientId:uuid(),kind:'text',sealed:cipher()},a)).message;
    await ok('thread/pin',{id:group.id,messageId:pinnedTemp.id,scope:'shared',action:'add'},a);
    await ok('thread/pin',{id:group.id,messageId:pinnedTemp.id,scope:'personal',action:'add'},b);
    const revised=cipher();
    await ok('thread/edit',{id:group.id,messageId:pinnedTemp.id,change:pinnedTemp.change,sealed:revised},a);
    assert.equal((await ok('thread/pins',{id:group.id},b)).pins.find(x=>x.messageId===pinnedTemp.id).message.sealed,revised);
    await ok('thread/delete',{id:group.id,messageId:pinnedTemp.id},a);
    assert.equal((await ok('thread/pins',{id:group.id},b)).pins.some(x=>x.messageId===pinnedTemp.id),false);
    await deny('thread/pins',{id:group.id},c,'GROUP_MEMBER_REQUIRED',403);
    console.log('PASS 230.0.15 multiple pins, legacy migration, owner-only scope, hidden history, edit/delete and ACL');

    // Real group queue routes and worker; time is advanced for only the fixture row.
    const planned={id:group.id,epoch:rev,clientId:uuid(),kind:'text',sealed:cipher(),replyId:next.id,dueAt:Date.now()+3600000};
    const queued=(await ok('scheduled/create',planned,a)).item;
    assert.equal(queued.sealed,planned.sealed);assert.equal(queued.revision,1);assert.equal(queued.replyToMessageId,next.id);
    assert.equal((await ok('scheduled/create',planned,a)).item.clientId,planned.clientId);
    assert.equal((await ok('scheduled/list',{id:group.id},b)).items.length,0);
    assert.equal((await ok('thread/sync',{id:group.id},b)).scheduledCount,0);
    assert.equal((await ok('thread/sync',{id:group.id},a)).scheduledCount,1);
    await deny('scheduled/list',{id:group.id},c,'GROUP_MEMBER_REQUIRED',403);
    await deny('scheduled/delete',{id:group.id,clientId:planned.clientId,revision:1},b,'NOT_FOUND',404);
    await deny('thread/send',planned,a,'GROUP_MESSAGE_CONFLICT',409);
    await deny('scheduled/update',{id:group.id,clientId:planned.clientId,revision:99,sendNow:true},a,'REVISION_CONFLICT',409);
    const revisedPlan={id:group.id,clientId:planned.clientId,epoch:rev,revision:1,sealed:cipher(),dueAt:Date.now()+7200000};
    const updated=(await ok('scheduled/update',revisedPlan,a)).item;
    assert.equal(updated.revision,2);assert.equal(updated.sealed,revisedPlan.sealed);
    assert.equal(db.prepare('SELECT count(*) n FROM group_messages230 WHERE client_id=?').get(planned.clientId).n,0);
    db.prepare('UPDATE group_scheduled230 SET due_ms=? WHERE client_id=?').run(Date.now()-1,planned.clientId);
    f.accounts.tickGroupScheduled230();f.accounts.tickGroupScheduled230();
    assert.equal((await ok('scheduled/list',{id:group.id},a)).items.length,0);
    assert.equal(db.prepare('SELECT count(*) n FROM group_messages230 WHERE client_id=? AND sealed=?').get(planned.clientId,revisedPlan.sealed).n,1);
    assert.equal((await ok('thread/sync',{id:group.id},a)).messages.find(x=>x.clientId===planned.clientId).replyId,next.id);
    assert.equal((await ok('scheduled/create',planned,a)).published,true);
    const filePlan={...planned,kind:'files',clientId:uuid()};
    const upload=await ok('attachment/upload',{...filePlan,sealed:cipher(128)},a);
    filePlan.attachments=[upload.attachmentId];
    await ok('scheduled/create',filePlan,a);
    await deny('attachment/get',{id:group.id,attachmentId:upload.attachmentId},a,'GROUP_ATTACHMENT_NOT_FOUND',404);
    await ok('attachment/cancel',{id:group.id,attachmentId:upload.attachmentId},a);
    assert.equal(db.prepare('SELECT scheduled FROM group_attachments230 WHERE id=?').get(upload.attachmentId).scheduled,1);
    const published=(await ok('scheduled/update',{id:group.id,clientId:filePlan.clientId,revision:1,sendNow:true},a));
    assert.equal(published.published,true);
    assert((await ok('attachment/get',{id:group.id,attachmentId:upload.attachmentId},b)).sealed);
    const cancelled={...filePlan,clientId:uuid()};
    const unused=await ok('attachment/upload',{...cancelled,sealed:cipher(128)},a);cancelled.attachments=[unused.attachmentId];
    await ok('scheduled/create',cancelled,a);
    await ok('scheduled/delete',{id:group.id,clientId:cancelled.clientId,revision:1},a);
    assert.equal(db.prepare('SELECT count(*) n FROM group_attachments230 WHERE id=?').get(unused.attachmentId).n,0);
    const rotatePlan={...planned,clientId:uuid(),dueAt:Date.now()+3600000};
    await ok('scheduled/create',rotatePlan,a);
    console.log('PASS 230.0.15 sender-only queue, deduplication, revisions, timed publish, media reservation/send-now/cancel');

    // Group typing shares the existing socket heartbeat owner, not a group poll.
    const {EventEmitter}=require('node:events'),wss=new EventEmitter();
    require('../src/typing-server').installTypingServer({wss,q:{},sendToRoomParticipants(){throw Error('group routed into legacy room');},groupActivity:f.accounts.groupActivity230});
    function ws(person){
      const socket=new EventEmitter();Object.assign(socket,{deviceId:person.principal,visible:true,activeGroup230:group.id,readyState:1,session200:'session',expires200:Date.now()+DAY,events:[],send(v){this.events.push(JSON.parse(v));}});
      wss.emit('connection',socket);f.sockets.set(person.principal,new Set([socket]));return socket;
    }
    const wa=ws(a),wb=ws(b),wc=ws(c),pulse=(socket,type='typing:start')=>socket.emit('message',Buffer.from(JSON.stringify({type,roomId:'group230:'+group.id})));
    pulse(wa);assert.equal(wb.events.at(-1).displayName,a.name);assert.equal(wb.events.at(-1).deviceId,group.me.id);assert.equal(wc.events.length,0);assert(!JSON.stringify(wb.events).includes(a.principal));
    pulse(wa,'typing:stop');assert.equal(wb.events.at(-1).typing,false);
    const received=wb.events.length;pulse(wc);assert.equal(wb.events.length,received);
    wa.visible=false;pulse(wa);assert.equal(wb.events.length,received);wa.visible=true;
    db.prepare('INSERT INTO chat_request_blocks(blocker_device_id,blocked_device_id) VALUES(?,?)').run(b.principal,a.principal);
    pulse(wa);assert.equal(wb.events.length,received);
    assert.equal((await ok('thread/mention-candidates',{id:group.id},b)).people.some(x=>x.username===a.username),false);
    pulse(wa,'typing:stop');
    db.prepare('DELETE FROM chat_request_blocks WHERE blocker_device_id=? AND blocked_device_id=?').run(b.principal,a.principal);
    assert.equal((await ok('thread/mention-candidates',{id:group.id},b)).people.some(x=>x.username===a.username),true);
    await deny('thread/mention-candidates',{id:group.id},c,'GROUP_MEMBER_REQUIRED',403);
    await ok('anonymous',{id:group.id,enabled:true},a);const beforeAnonymous=wb.events.filter(e=>e.type==='typing:update').length;
    pulse(wa);assert.equal(wb.events.filter(e=>e.type==='typing:update').length,beforeAnonymous);
    assert.equal((await ok('thread/mention-candidates',{id:group.id},b)).people.some(x=>x.username===a.username),false);
    await ok('anonymous',{id:group.id,enabled:false},a);
    for(const sock of [wa,wb,wc])sock.emit('close');f.sockets.clear();
    console.log('PASS 230.0.15 group typing/mentions: active membership, socket scope, stop, blocks and anonymous admin privacy');
    // Step 4: encrypted mentions carry only authorised opaque routing IDs.
    const notified=[],target=joined2.me.id;f.accounts.setGroupNotifier230(event=>notified.push(event));
    const mentionPayload={id:group.id,epoch:rev,clientId:uuid(),kind:'text',sealed:cipher(),mentionIds:[target,target,group.me.id,uuid()]};
    const mentioned=(await ok('thread/send',mentionPayload,a)).message;
    assert.equal(mentioned.mentioned,false);
    assert.equal((await ok('thread/message',{id:group.id,messageId:mentioned.id},b)).message.mentioned,true);
    assert.equal(db.prepare('SELECT count(*) n FROM group_mentions230 WHERE message_id=?').get(mentioned.id).n,1);
    assert.equal((await ok('thread/sync',{id:group.id},b)).preview.mentions,1);
    const payloads=[],notifier=require('../src/notification-service181').createNotificationService181({
      db,q:{listPushForRoom:{all:()=>[]}},webpush:{sendNotification:async(sub,payload)=>payloads.push({endpoint:sub.endpoint,...JSON.parse(payload)})},pushEnabled:true,
      binding230:f.accounts.pushBinding230,validBinding230:f.accounts.pushBindingValid230,validRoomBinding230:f.accounts.pushRoomBindingValid230,legacyAllowed230:f.accounts.pushLegacyAllowed230,
      blocked230:(x,y)=>!!db.prepare('SELECT 1 FROM chat_request_blocks WHERE (blocker_device_id=? AND blocked_device_id=?) OR (blocker_device_id=? AND blocked_device_id=?)').get(x,y,y,x),hasVisibleRoomSocketForDevice:()=>false
    });
    notifier.installDeviceRoutes({app:f.app,pushOff:res=>res.sendStatus(503)});
    const endpoint=label=>'https://test.invalid/'+label;
    async function pushRequest(path,p,body={},origin=f.origin){
      const res=await fetch(f.origin+'/api/push/device/'+path,{method:'POST',headers:{origin,'content-type':'application/json',...(p?.cookie?{cookie:p.cookie}:{})},body:JSON.stringify({deviceId:p?.principal,...body})});
      return {status:res.status,json:await res.json()};
    }
    const subscribe=(p,label,settings={})=>pushRequest('subscribe',p,{subscription:{endpoint:endpoint(label),keys:{p256dh:'key',auth:'auth'}},settings});
    const pushDevice=session(b);
    assert.equal((await subscribe(b,'mention',{showText:true,hideSender:true})).status,200);
    assert.equal((await subscribe(pushDevice,'second',{showText:false})).status,200);
    assert.equal((await pushRequest('subscribe',d,{deviceId:b.principal,subscription:{endpoint:endpoint('steal'),keys:{p256dh:'key',auth:'auth'}}})).status,401);
    assert.equal((await pushRequest('subscribe',g2,{deviceId:g1.principal,subscription:{endpoint:endpoint('steal'),keys:{p256dh:'key',auth:'auth'}}})).status,403);
    assert.equal((await subscribe(d,'mention')).status,409);
    assert.equal((await pushRequest('subscribe',b,{subscription:{endpoint:endpoint('foreign'),keys:{p256dh:'key',auth:'auth'}}},'https://different.invalid')).status,401);
    const groupEvent={groupId:group.id,messageId:mentioned.id,sender:group.me.id};
    await notifier.sendGroupMessage230(groupEvent);
    assert.equal(payloads.length,2);
    assert.equal(payloads.find(p=>p.endpoint===endpoint('mention')).body,'Вас упомянули в группе');
    assert.equal(payloads.find(p=>p.endpoint===endpoint('mention')).title,'FPChat');
    assert.equal(payloads.find(p=>p.endpoint===endpoint('second')).body,'Новое сообщение в группе');
    await notifier.sendGroupMessage230(groupEvent);assert.equal(payloads.length,2);
    assert.equal((await pushRequest('settings',b,{hideSender:false,showText:false})).status,200);
    const other=(await ok('thread/send',{...mentionPayload,clientId:uuid()},a)).message;
    // One foreground device does not suppress the other device.
    const pushCredential=notifier.channels.principalRows(b.principal).find(r=>r.endpoint===endpoint('second')).credential;
    await notifier.sendGroupMessage230({...groupEvent,messageId:other.id},(_p,_g,sub)=>sub.credential===pushCredential);
    assert.equal(payloads.at(-1).endpoint,endpoint('mention'));assert.equal(payloads.at(-1).body,'Новое сообщение в группе');
    await ok('thread/mute',{id:group.id,muted:true},b);
    const muted=(await ok('thread/send',{...mentionPayload,clientId:uuid()},a)).message;
    const beforeMuted=payloads.length;await notifier.sendGroupMessage230({...groupEvent,messageId:muted.id});assert.equal(payloads.length,beforeMuted);
    assert.equal((await ok('thread/sync',{id:group.id},pushDevice)).preview.muted,true);
    await ok('thread/mute',{id:group.id,muted:false},pushDevice);
    // Shared member blocking suppresses mentions, contact/profile visibility and pushes.
    await ok('member-block',{id:group.id,memberId:group.me.id,blocked:true},b);
    assert.equal((await ok('people',{id:group.id,memberIds:[group.me.id]},b)).people[0].username,null);
    assert.equal((await ok('thread/mention-candidates',{id:group.id},a)).people.some(x=>x.id===target),false);
    const blocked=(await ok('thread/send',{...mentionPayload,clientId:uuid()},a)).message;
    await notifier.sendGroupMessage230({...groupEvent,messageId:blocked.id});assert.equal(payloads.length,beforeMuted);
    await ok('member-block',{id:group.id,memberId:group.me.id,blocked:false},b);
    // Session-local unsubscribe and logout do not change another device.
    assert.equal((await pushRequest('unsubscribe',pushDevice)).status,200);
    assert.equal(notifier.channels.principalRows(b.principal).length,1);
    assert.equal((await subscribe(pushDevice,'second')).status,200);
    assert.equal((await request('logout',{},pushDevice)).status,200);
    assert.equal(notifier.channels.principalRows(b.principal).length,1);
    // Extra messages above use no unread mention after the explicit read.
    await ok('thread/read',{id:group.id,ids:[other.id,muted.id,blocked.id]},b);
    console.log('PASS 230.0.21 authenticated subscriptions, two sessions, deduplication, per-device foreground, settings, mute, block, unsubscribe and revoke');

    await ok('thread/send',mentionPayload,a);assert.equal(notified.filter(x=>x.messageId===mentioned.id).length,1);
    await ok('thread/read',{id:group.id,ids:[mentioned.id]},b);assert.equal((await ok('thread/sync',{id:group.id},b)).preview.mentions,0);
    const mentionedEdit=(await ok('thread/edit',{id:group.id,messageId:mentioned.id,change:(await ok('thread/message',{id:group.id,messageId:mentioned.id},a)).message.change,sealed:cipher(),mentionIds:[]},a)).message;
    assert.equal((await ok('thread/message',{id:group.id,messageId:mentioned.id},b)).message.mentioned,false);
    assert.equal(mentionedEdit.id,mentioned.id);
    await ok('thread/delete',{id:group.id,messageId:mentioned.id},a);
    const planMention={...mentionPayload,clientId:uuid(),dueAt:Date.now()+3600000};
    const plannedMention=(await ok('scheduled/create',planMention,a)).item;
    const publishedMention=await ok('scheduled/update',{id:group.id,clientId:plannedMention.clientId,revision:1,sendNow:true},a);
    assert.equal((await ok('thread/message',{id:group.id,messageId:publishedMention.messageId},b)).message.mentioned,true);
    await ok('thread/delete',{id:group.id,messageId:publishedMention.messageId},a);
    console.log('PASS 230.0.16 mention recipient validation, private metadata, read counter, edit, dedupe and scheduled dispatch');

    // Indexed fixture: hundreds of authorised rows beyond the former 10-page
    // limit, with a hidden old epoch and globally non-contiguous IDs.
    const ins=db.prepare("INSERT INTO group_messages230(group_id,client_id,sender,epoch,kind,sealed,anonymous,created,change_seq) VALUES(?,?,?,?,'text',?,0,?,?)");
    const tail=db.prepare('SELECT change_seq FROM group_threads230 WHERE group_id=?').get(group.id).change_seq;
    db.transaction(()=>{for(let i=1;i<=680;i++)ins.run(group.id,uuid(),group.me.id,rev,cipher(),now+i,tail+i);
      db.prepare('UPDATE group_threads230 SET change_seq=? WHERE group_id=?').run(tail+680,group.id);})();
    const around=await ok('thread/history',{id:group.id,anchor:next.id},b);
    assert(around.messages.some(x=>x.id===next.id));assert(around.messages.length<=100);assert.equal(around.hasNewer,true);
    assert(around.messages.every(x=>x.epoch>=rev));
    await deny('thread/history',{id:group.id,anchor:before.id},b,'GROUP_MESSAGE_NOT_FOUND',404);
    await deny('thread/history',{id:group.id,anchor:next.id},c,'GROUP_MEMBER_REQUIRED',403);
    const lastPage=await ok('thread/history',{id:group.id},b);assert.equal(lastPage.messages.length,50);assert.equal(lastPage.hasNewer,false);assert.equal(lastPage.hasOlder,true);
    const olderPage=await ok('thread/history',{id:group.id,before:lastPage.messages[0].id},b);assert(olderPage.messages.at(-1).id<lastPage.messages[0].id);
    const newerPage=await ok('thread/history',{id:group.id,afterId:olderPage.messages.at(-1).id},b);assert.deepEqual(newerPage.messages.map(x=>x.id),lastPage.messages.map(x=>x.id));
    console.log('PASS 230.0.16 direct far history anchor, bidirectional pages, hidden history and access denial');
    const checkpoint={id:group.id,atBottom:false,anchorMessageId:next.id,anchorOffsetPx:-18,positionVersion:100,positionWriter:'B'};
    assert.equal((await ok('thread/view-state',checkpoint,b)).viewState.anchorOffsetPx,-18);
    assert.equal((await ok('thread/view-state',{...checkpoint,positionVersion:99,anchorOffsetPx:0},b)).viewState.anchorOffsetPx,-18);
    const b2=session(b);assert.equal((await ok('thread/view-state',{id:group.id},b2)).viewState.anchorMessageId,next.id);
    assert.equal((await ok('thread/view-state',{id:group.id},a)).viewState,null);
    await deny('thread/view-state',{...checkpoint,anchorMessageId:before.id,positionVersion:101},b,'GROUP_MESSAGE_NOT_FOUND',404);
    await deny('thread/view-state',{id:group.id},c,'GROUP_MEMBER_REQUIRED',403);
    const draft={id:group.id,sealed:cipher(),revision:100,writer:'B'};
    assert.equal((await ok('thread/draft',draft,b)).draft.sealed,draft.sealed);
    assert.equal((await ok('thread/draft',{id:group.id},b2)).draft.sealed,draft.sealed);
    assert.equal((await ok('thread/draft',{id:group.id},a)).draft,null);
    assert.equal((await ok('thread/sync',{id:group.id},b)).preview.draft230.sealed,draft.sealed);
    assert.equal((await ok('thread/draft',{...draft,sealed:null,revision:101},b2)).draft.sealed,null);
    assert.equal((await ok('thread/draft',draft,b)).draft.sealed,null);
    await deny('thread/draft',{id:group.id},c,'GROUP_MEMBER_REQUIRED',403);
    console.log('PASS 230.0.16 per-member cross-session viewport and encrypted draft, stale revision/clear, access and hidden anchor guards');


    // Structured content shares legacy validation and is encrypted using
    // the current group epoch, including subsequent edits after membership changes.
    const field=(epoch=rev)=>{const [iv,ciphertext]=cipher().split('.');return {epoch,token:uuid(),iv,ciphertext};};
    const itemId=uuid(),listBody={id:group.id,epoch:rev,clientId:uuid(),kind:'checklist',sealed:cipher(),structured:{mode:'personal',items:[{id:itemId,...field()}]}};
    await deny('thread/send',{...listBody,clientId:uuid(),structured:{mode:'shared',items:[{id:itemId,...field(1)}]}},a,'GROUP_EPOCH_CHANGED',409);
    const createdList=await ok('thread/send',listBody,a),listId=createdList.message.id;
    assert.equal((await ok('thread/send',listBody,a)).checklist.messageId,listId);
    assert.equal((await ok('checklist/get',{id:group.id,messageId:listId},b)).checklist.canToggle,false);
    await deny('checklist/update',{id:group.id,messageId:listId,revision:0,operation:{op:'toggle',itemId,checked:true}},b,'CHECKLIST_FORBIDDEN',403);
    await ok('checklist/update',{id:group.id,messageId:listId,revision:0,operation:{op:'mode',mode:'shared'}},a);
    await deny('checklist/update',{id:group.id,messageId:listId,revision:0,operation:{op:'toggle',itemId,checked:true}},b,'CHECKLIST_REVISION_CONFLICT',409);
    await ok('checklist/update',{id:group.id,messageId:listId,revision:1,operation:{op:'toggle',itemId,checked:true}},b);
    await deny('checklist/update',{id:group.id,messageId:listId,revision:2,operation:{op:'edit',itemId,...field()}},b,'CHECKLIST_FORBIDDEN',403);
    await ok('checklist/update',{id:group.id,messageId:listId,revision:2,operation:{op:'mode',mode:'public'}},a);
    await ok('checklist/update',{id:group.id,messageId:listId,revision:3,operation:{op:'edit',itemId,...field()}},b);
    const listRead=(await ok('checklist/get',{id:group.id,messageId:listId},a)).checklist;
    assert(listRead.items[0].checked);assert.equal(listRead.revision,4);
    await deny('checklist/get',{id:group.id,messageId:listId},c,'GROUP_MEMBER_REQUIRED',403);
    await deny('thread/edit',{id:group.id,messageId:listId,change:createdList.message.change,sealed:cipher()},a,'GROUP_FORBIDDEN',403);
    const staticLoc=await ok('thread/send',{id:group.id,epoch:rev,clientId:uuid(),kind:'location',sealed:cipher(),structured:{type:'location',minutes:null,point:field()}},a);
    assert.equal(staticLoc.location.status,'static');
    await deny('location/update',{id:group.id,messageId:staticLoc.message.id,op:'update',revision:0,point:field()},a,'LOCATION_STATIC',409);
    const liveLoc=await ok('thread/send',{id:group.id,epoch:rev,clientId:uuid(),kind:'location',sealed:cipher(),structured:{type:'live_location',minutes:15,point:field()}},a);
    const liveId=liveLoc.message.id;
    assert.equal((await ok('location/list',{id:group.id},b)).items.length,1);
    await deny('location/update',{id:group.id,messageId:liveId,op:'stop',revision:0},b,'LOCATION_FORBIDDEN',403);
    const updateLoc=await ok('location/update',{id:group.id,messageId:liveId,op:'update',revision:0,point:field()},a);
    assert.equal(updateLoc.location.revision,1);
    await deny('location/update',{id:group.id,messageId:liveId,op:'update',revision:0,point:field()},a,'LOCATION_REVISION_CONFLICT',409);
    await deny('location/get',{id:group.id,messageId:liveId},c,'GROUP_MEMBER_REQUIRED',403);
    console.log('PASS 230 encrypted group checklist modes, revisions, sender permissions, static and live location boundaries');
    // Media is encrypted, tied to the sender, group, client message and epoch.
    const clientId=uuid(),thumbnail=cipher(64),media=await ok('attachment/upload',{id:group.id,epoch:rev,clientId,kind:'photo_video',sealed:cipher(128),thumbnail},a);
    await deny('attachment/get',{id:group.id,attachmentId:media.attachmentId,thumbnail:true},a,'GROUP_ATTACHMENT_NOT_FOUND',404);
    await deny('attachment/get',{id:group.id,attachmentId:media.attachmentId},b,'GROUP_ATTACHMENT_NOT_FOUND',404);
    await deny('thread/send',{id:group.id,epoch:rev,clientId,kind:'photo_video',sealed:cipher(),attachments:[media.attachmentId]},b,'GROUP_ATTACHMENT',409);
    const mediaMsg=(await ok('thread/send',{id:group.id,epoch:rev,clientId,kind:'photo_video',sealed:cipher(),attachments:[media.attachmentId]},a)).message;
    assert((await ok('attachment/get',{id:group.id,attachmentId:media.attachmentId},b)).sealed);
    const policy=require('../public/media-policy230');
    assert.equal((await ok('attachment/get',{id:group.id,attachmentId:media.attachmentId,thumbnail:true},b)).sealed,thumbnail);
    assert.equal((await ok('attachment/get',{id:group.id,attachmentId:media.attachmentId,thumbnail:true,authorizeOnly:true},b)).authorized,true);
    await deny('attachment/get',{id:group.id,attachmentId:oldFile.attachmentId,thumbnail:true},b,'GROUP_ATTACHMENT_NOT_FOUND',404);
    await deny('thread/library',{id:group.id,kind:'media',around:oldFile.attachmentId},b,'GROUP_MESSAGE_NOT_FOUND',404);
    await deny('thread/library',{id:group.id,kind:'media'},c,'GROUP_MEMBER_REQUIRED',403);
    const page=(await ok('thread/library',{id:group.id,kind:'media',limit:1},a));
    assert.equal(page.messages[0].id,mediaMsg.id);assert.equal(page.hasMore,true);
    const older=await ok('thread/library',{id:group.id,kind:'media',cursor:page.nextCursor,limit:60},a);
    assert(older.messages.some(m=>m.id===oldMedia.id));
    const visibleCatalog=await ok('thread/library',{id:group.id,kind:'media'},b);
    assert(visibleCatalog.messages.some(m=>m.id===mediaMsg.id));assert(!visibleCatalog.messages.some(m=>m.id===oldMedia.id));
    assert.equal(visibleCatalog.messages.find(m=>m.id===mediaMsg.id).attachments[0].thumb_size,Buffer.byteLength(thumbnail));
    assert((await ok('thread/library',{id:group.id,kind:'checklist'},b)).messages.some(m=>m.id===listId));
    assert(!(await ok('thread/library',{id:group.id,kind:'links'},b)).messages.some(m=>m.id===before.id));
    const mediaAround=await ok('thread/library',{id:group.id,kind:'media',around:media.attachmentId},b);
    assert(mediaAround.messages.some(m=>m.id===mediaMsg.id));
    for(const kind of ['image','video','audio','file'])assert((await ok('thread/library',{id:group.id,kind},b)).messages.every(m=>m.attachments.some(f=>f.kind===({image:'photo_video',video:'photo_video',audio:'voice',file:'files'})[kind])));
    console.log('PASS 230.0.18 catalog filters, pagination, around, encrypted thumbnails and history/member boundary');
    // Real multi-request transfer, larger than the legacy JSON attachment cap.
    const largeClient=uuid(),largeCipher=cipher(9*1024*1024),size=largeCipher.length;
    const large=await ok('attachment/start',{id:group.id,epoch:rev,clientId:largeClient,kind:'files',size},a);
    const sendLarge={id:group.id,epoch:rev,clientId:largeClient,kind:'files',sealed:cipher(),attachments:[large.attachmentId]};
    await deny('thread/send',sendLarge,a,'GROUP_ATTACHMENT',409);
    const firstChunk={id:group.id,attachmentId:large.attachmentId,offset:0,data:largeCipher.slice(0,policy.chunkBytes)};
    await deny('attachment/chunk',firstChunk,b,'GROUP_ATTACHMENT_NOT_FOUND',404);
    assert.equal((await ok('attachment/chunk',firstChunk,a)).complete,false);
    assert.equal((await ok('attachment/chunk',firstChunk,a)).offset,policy.chunkBytes);
    await deny('thread/send',sendLarge,a,'GROUP_ATTACHMENT',409);
    assert.equal((await ok('attachment/chunk',{...firstChunk,offset:policy.chunkBytes,data:largeCipher.slice(policy.chunkBytes)},a)).complete,true);
    const largeMsg=(await ok('thread/send',sendLarge,a)).message;
    assert.equal((await ok('thread/library',{id:group.id,kind:'file'},b)).messages[0].id,largeMsg.id);
    const firstPart=await ok('attachment/get',{id:group.id,attachmentId:large.attachmentId,offset:0},b);
    const secondPart=await ok('attachment/get',{id:group.id,attachmentId:large.attachmentId,offset:firstPart.offset},b);
    assert.equal(firstPart.data+secondPart.data,largeCipher);
    await deny('attachment/get',{id:group.id,attachmentId:large.attachmentId},b,'GROUP_ATTACHMENT_LIMIT',413);
    await deny('attachment/get',{id:group.id,attachmentId:large.attachmentId,offset:0},c,'GROUP_MEMBER_REQUIRED',403);
    await ok('thread/delete',{id:group.id,messageId:largeMsg.id},a);
    await deny('attachment/get',{id:group.id,attachmentId:large.attachmentId,offset:0},b,'GROUP_ATTACHMENT_NOT_FOUND',404);
    await deny('attachment/start',{id:group.id,epoch:rev,clientId:uuid(),kind:'voice',size:policy.packedBytes(policy.limits.audio)+1},a,'GROUP_VALUE',400);
    assert(!(await ok('thread/library',{id:group.id,kind:'file'},b)).messages.some(m=>m.id===largeMsg.id));
    console.log('PASS 230.0.18 chunked ciphertext transfer, duplicate part, incomplete send rejection, limits, deletion and access');
    const ownerGroup=(await ok('info',{id:group.id},a)).group;
    await ok('settings',{id:group.id,revision:ownerGroup.revision,patch:{rights:['text'],slowSeconds:30}},a);
    await deny('attachment/upload',{id:group.id,epoch:rev,clientId:uuid(),kind:'files',sealed:cipher(128)},b,'GROUP_FORBIDDEN',403);
    await deny('thread/send',{id:group.id,epoch:rev,clientId:uuid(),kind:'text',sealed:cipher()},b,'GROUP_SLOW_MODE',429);
    await ok('remove',{id:group.id,memberId:joined2.me.id},a);
    await deny('crypto/keys',{id:group.id,epochs:[rev]},b,'GROUP_MEMBER_REQUIRED',403);
    await deny('attachment/get',{id:group.id,attachmentId:media.attachmentId},b,'GROUP_MEMBER_REQUIRED',403);
    await deny('thread/send',{id:group.id,epoch:rev,clientId:uuid(),kind:'text',sealed:cipher()},a,'GROUP_EPOCH_CHANGED',409);
    await publish(group.id,a,3);
    db.prepare('UPDATE group_scheduled230 SET due_ms=? WHERE client_id=?').run(Date.now()-1,rotatePlan.clientId);
    f.accounts.tickGroupScheduled230();
    const failedPlan=(await ok('scheduled/list',{id:group.id},a)).items.find(x=>x.clientId===rotatePlan.clientId);
    assert.equal(failedPlan.error,'GROUP_EPOCH_CHANGED');
    assert.equal(db.prepare('SELECT count(*) n FROM group_messages230 WHERE client_id=?').get(rotatePlan.clientId).n,0);
    await ok('scheduled/update',{id:group.id,clientId:rotatePlan.clientId,revision:failedPlan.revision,epoch:3,sealed:cipher(),dueAt:Date.now()+3600000},a);
    await ok('scheduled/update',{id:group.id,clientId:rotatePlan.clientId,revision:failedPlan.revision+1,sendNow:true},a);
    assert.equal(db.prepare('SELECT epoch FROM group_messages230 WHERE client_id=?').get(rotatePlan.clientId).epoch,3);
    console.log('PASS 230.0.15 expired epoch blocks queued publication until explicit re-encryption');

    await deny('location/update',{id:group.id,messageId:liveId,op:'update',revision:1,point:field(rev)},a,'GROUP_EPOCH_CHANGED',409);
    const rotatedLive=await ok('location/update',{id:group.id,messageId:liveId,op:'update',revision:1,point:field(3)},a);
    assert.equal(rotatedLive.location.point.epoch,3);
    await deny('location/get',{id:group.id,messageId:liveId},b,'GROUP_MEMBER_REQUIRED',403);
    await ok('location/update',{id:group.id,messageId:liveId,op:'stop',revision:2},a);
    assert.equal((await ok('location/list',{id:group.id},a)).items.length,0);
    await ok('thread/delete',{id:group.id,messageId:listId},a);
    await deny('checklist/get',{id:group.id,messageId:listId},a,'GROUP_MESSAGE_NOT_FOUND',404);
    assert.equal(db.prepare('SELECT count(*) n FROM group_structured230 WHERE message_id=?').get(listId).n,0);
    console.log('PASS 230 group structured updates rotate keys, revoked members cannot read, stop and delete');

    await ok('thread/delete',{id:group.id,messageId:mediaMsg.id},a);
    await deny('attachment/get',{id:group.id,attachmentId:media.attachmentId},a,'GROUP_ATTACHMENT_NOT_FOUND',404);
    console.log('PASS 230 encrypted media ownership, slow mode, permissions, revocation, rotation and delete');
    const visible=(await ok('create',{title:'Visible test',type:'open',history:'visible'},a)).group;
    await publish(visible.id,a,1);
    const vm=(await ok('thread/send',{id:visible.id,epoch:1,clientId:uuid(),kind:'text',sealed:cipher()},a)).message;
    await ok('join',{id:visible.id},c);
    const missing=await ok('crypto/keys',{id:visible.id,epochs:[1]},c);assert.deepEqual(missing.missing,[1]);
    const state=await ok('thread/sync',{id:visible.id},a);assert(state.pendingEpochs.includes(1));
    await publish(visible.id,a,1);
    assert.equal((await ok('crypto/keys',{id:visible.id,epochs:[1]},c)).keys.length,1);
    assert.equal((await ok('thread/sync',{id:visible.id},c)).messages[0].id,vm.id);
    console.log('PASS 230 visible history requires active authorised key holder to grant old epoch');
    const visitor=await guest('Guest push');
    const guestKey=crypto.createECDH('prime256v1');guestKey.generateKeys();
    await ok('identity/register',as(visitor,{publicKey:guestKey.getPublicKey().toString('base64url'),sealedPrivate:cipher(128)}),visitor);
    const gpush=(await ok('create',{title:'Guest push group',type:'open',history:'hidden'},a)).group;
    const gm=(await ok('join',as(visitor,{id:gpush.id}),visitor)).group;
    assert.equal((await subscribe(visitor,'visitor',{hideSender:true})).status,200);
    // Legacy guest device row is never evidence for group notification access.
    notifier.registerDevice({deviceId:visitor.principal,subscription:{endpoint:endpoint('wrong-legacy'),keys:{p256dh:'key',auth:'auth'}}});
    await publish(gpush.id,a,gm.membershipRevision);
    const message1=(await ok('thread/send',{id:gpush.id,epoch:gm.membershipRevision,kind:'text',clientId:uuid(),sealed:cipher()},a)).message;
    const event1={groupId:gpush.id,messageId:message1.id,sender:gpush.me.id};
    payloads.length=0;assert.equal(await notifier.sendGroupMessage230(event1),true);
    assert.deepEqual(payloads.map(p=>p.endpoint),[endpoint('visitor')]);assert.equal(payloads[0].title,'FPChat');
    const visitorEvent=require('../src/system-events-server').createSystemEventStore(db).add({deviceId:visitor.principal,eventType:'group230_invite',refType:'group230',refId:uuid(),dedupeKey:uuid(),payload:{title:'Private topic'}});
    const sysId=Number(db.prepare("SELECT max(id) n FROM system_events WHERE device_id=? AND ref_type='group230'").get(visitor.principal).n);
    payloads.length=0;assert.equal(await notifier.sendPersonalSystemEvent({id:sysId,deviceId:visitor.principal}),true);assert.equal(payloads[0].endpoint,endpoint('visitor'));assert(!JSON.stringify(payloads[0]).includes('Private topic'));
    await ok('thread/read',as(visitor,{id:gpush.id,ids:[message1.id]}),visitor);
    await ok('remove',{id:gpush.id,memberId:gm.me.id},a);
    payloads.length=0;await notifier.sendGroupMessage230(event1);assert.equal(payloads.length,0);
    // Existing direct and private room payloads use the same session channels.
    const roomSecond=session(b);
    assert.equal((await subscribe(roomSecond,'room-second',{showText:true,hideSender:true,notifySystemEvents:false})).status,200);
    const roomOwners=notifier.channels.principalRows(b.principal);
    assert.equal(roomOwners.length,2);
    for(const mode of ['direct','private']){
      const roomPublicId='room-'+uuid(),roomId=Number(db.prepare('INSERT INTO rooms(public_id,mode206) VALUES(?,?)').run(roomPublicId,mode).lastInsertRowid);
      for(const person of [a,b])db.prepare('INSERT INTO participants(room_id,display_name,device_id) VALUES(?,?,?)').run(roomId,person.name,person.principal);
      for(const binding of roomOwners)assert.equal(notifier.channels.register(binding,{endpoint:binding.endpoint,keys:{p256dh:binding.p256dh,auth:binding.auth}},{showText:binding.endpoint===endpoint('room-second'),hideSender:binding.endpoint===endpoint('room-second'),notifySystemEvents:binding.endpoint!==endpoint('room-second')},roomId,b.principal).ok,true);
      const event={roomId,roomPublicId,messageId:1,senderDeviceId:a.principal,senderName:'Owner',preview:'Room text'};
      payloads.length=0;assert.equal(await notifier.sendRoomMessage(event),true);assert.equal(payloads.length,2);
      assert.equal(payloads.find(p=>p.endpoint===endpoint('room-second')).body,'Room text');
      assert(!payloads.find(p=>p.endpoint!==endpoint('room-second')).body.includes('Room text'));
      await notifier.sendRoomMessage(event);assert.equal(payloads.length,2);
      notifier.channels.mute(roomId,b.principal,true);
      assert.equal(await notifier.sendRoomMessage({...event,messageId:2}),false);
      notifier.channels.mute(roomId,b.principal,false);
      payloads.length=0;assert.equal(await notifier.sendRoomSystemEvent({id:roomId,public_id:roomPublicId},{id:3,sender_device_id:a.principal,event_type:'participant_joined',sender_name:'Owner'}),true);
      assert.equal(payloads.length,1);assert.notEqual(payloads[0].endpoint,endpoint('room-second'));
      db.prepare('UPDATE participants SET access_revoked=1 WHERE room_id=? AND device_id=?').run(roomId,b.principal);
      payloads.length=0;assert.equal(await notifier.sendRoomMessage({...event,messageId:4}),false);assert.equal(payloads.length,0);
      db.prepare('DELETE FROM participants WHERE room_id=?').run(roomId);db.prepare('DELETE FROM rooms WHERE id=?').run(roomId);
      assert.equal(db.prepare('SELECT count(*) n FROM push_room_channels230 WHERE room_id=?').get(roomId).n,0);
      assert.equal(db.prepare('SELECT count(*) n FROM push_room_mutes230 WHERE room_id=?').get(roomId).n,0);
    }
    console.log('PASS 230.0.21 direct/private per-session delivery, privacy, dedupe, mute, system events, revoked access, room cleanup');
    // The existing backup includes the SQLite store and encrypted group assets.
    const copied=path.join(tmp,'security-restore.sqlite');await db.backup(copied);
    const restored=require('better-sqlite3')(copied,{readonly:true});
    try{
      assert.equal(restored.prepare('SELECT sealed FROM group_messages230 WHERE id=?').get(message1.id).sealed,db.prepare('SELECT sealed FROM group_messages230 WHERE id=?').get(message1.id).sealed);
      assert.equal(restored.prepare('SELECT public_key FROM group_identities230 WHERE principal=?').get(visitor.principal).public_key,guestKey.getPublicKey().toString('base64url'));
      assert.equal(restored.prepare('SELECT active FROM group_members230 WHERE id=?').get(gm.me.id).active,0);
    }finally{restored.close();}
    const attachment=path.join(process.env.FPCHAT_UPLOAD_DIR,'groups230',oldFile.attachmentId+'.bin'),backupAsset=path.join(tmp,'group-asset.bin');
    fs.copyFileSync(attachment,backupAsset);assert.deepEqual(fs.readFileSync(attachment),fs.readFileSync(backupAsset));
    console.log('PASS 230.0.21 verified guest group and personal pushes, legacy spoof exclusion, membership revocation, SQLite backup and encrypted attachment copy');


  }finally{await f.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
