'use strict';
// Public fields are an explicit, revocable publication. The account vault and
// the contact list are never read by this service. Room imports grant no rights.
function installProfileCards({db,post,authorized,current,owns,check}){
  db.exec(`CREATE TABLE IF NOT EXISTS profile_cards206(
    account TEXT PRIMARY KEY REFERENCES accounts200(id) ON DELETE CASCADE,
    bio TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '',
    bio_scope TEXT NOT NULL DEFAULT 'none', photo_scope TEXT NOT NULL DEFAULT 'none',
    revision INTEGER NOT NULL DEFAULT 1)`);
  const read=db.prepare('SELECT bio,photo,bio_scope AS bioScope,photo_scope AS photoScope,revision FROM profile_cards206 WHERE account=?');
  const blank={bio:'',photo:'',bioScope:'none',photoScope:'none',revision:0};
  const write=db.prepare(`INSERT INTO profile_cards206(account,bio,photo,bio_scope,photo_scope)
    VALUES(@account,@bio,@photo,@bioScope,@photoScope)
    ON CONFLICT(account) DO UPDATE SET bio=excluded.bio,photo=excluded.photo,
      bio_scope=excluded.bio_scope,photo_scope=excluded.photo_scope,revision=revision+1`);
  const scopes=new Set(['none','peers','all']);
  post('card-settings',(req,res,b)=>{
    const {account}=authorized(req);
    const saved=read.get(account)||blank;
    if(b.save===undefined)return {card:saved};
    check(b.save===true&&b.revision===saved.revision,'CARD_CHANGED',409);
    const {bio,photo,bioScope,photoScope}=b;
    check(scopes.has(bioScope)&&scopes.has(photoScope)&&typeof bio==='string'&&Array.from(bio).length<=150);
    check(typeof photo==='string'&&photo.length<=90100&&
      (photoScope==='none'?photo==='':/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(photo)));
    write.run({account,bio:bioScope==='none'?'':bio.trim(),photo,bioScope,photoScope});
    return {card:read.get(account)};
  });
  post('unpublish-photo',req=>{
    db.prepare("UPDATE profile_cards206 SET photo='',photo_scope='none',revision=revision+1 WHERE account=? AND photo_scope<>'none'").run(authorized(req).account);
  });
  // Username privacy and block tables are installed by their respective modules.
  let findOwner,audience;
  post('card',(req,res,b)=>{
    const session=current(req);
    const viewer=session?.principal||(typeof b.viewer==='string'&&owns(req,b.viewer)?b.viewer:'');
    const username=typeof b.username==='string'?b.username.toLowerCase():'';
    check(/^[a-z0-9_]{4,32}$/.test(username));
    findOwner??=db.prepare(`SELECT p.device_id AS id,a.id AS account,COALESCE(s.allow_username_search,1) AS visible
      FROM user_profiles p JOIN accounts200 a ON a.principal=p.device_id
      LEFT JOIN user_privacy_settings s ON s.device_id=p.device_id
      WHERE p.username_normalized=?`);
    // Only a verified linked participant counts for peer visibility. Check
    // blocks in both directions, including the original pair of guest IDs.
    audience??=db.prepare(`WITH owner(id) AS (
        SELECT @owner UNION SELECT principal FROM account_guests200 WHERE account=@account
      ), viewer(id) AS (
        SELECT @viewer UNION SELECT principal FROM account_guests200 WHERE account=@session
      )
      SELECT EXISTS(SELECT 1 FROM chat_request_blocks WHERE
        (blocker_device_id IN owner AND blocked_device_id IN viewer) OR
        (blocker_device_id IN viewer AND blocked_device_id IN owner)) AS blocked,
      EXISTS(SELECT 1 FROM participants p JOIN participants v ON p.room_id=v.room_id AND p.id<>v.id
        JOIN rooms r ON p.room_id=r.id WHERE p.device_id IN owner AND v.device_id IN viewer
        AND p.access_revoked=0 AND v.access_revoked=0 AND r.status='open'
        AND (r.expires206 IS NULL OR r.expires206>@now)) AS peer`);
    const owner=findOwner.get(username),empty={bio:'',photo:''};
    if(!owner||!owner.visible)return empty;
    const card=read.get(owner.account);
    if(!card)return empty;
    const access=viewer&&audience.get({owner:owner.id,account:owner.account,viewer,session:session?.account||'',now:Date.now()});
    if(access?.blocked)return empty;
    const peer=viewer===owner.id||access?.peer;
    const allows=scope=>scope==='all'||(scope==='peers'&&peer);
    return {bio:allows(card.bioScope)?card.bio:'',photo:allows(card.photoScope)?card.photo:''};
  });
}
module.exports={installProfileCards};
