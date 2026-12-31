'use strict';
// Stable role IDs, group-scoped definitions and atomically checked hierarchy.
// The original membership role remains a coarse compatibility field only.
const {randomUUID}=require('node:crypto');
const SEND=['text','photo_video','files','voice','gif_sticker','location','checklist'];
const ADMIN=['info','settings','invite','approve','remove','ban','restrict','links','pin','delete_messages','roles','audit','anonymous'];
const ALL=[...SEND,'react','forward',...ADMIN,'bypass_slow'];
const BUILTINS=['owner','admin','moderator','member','guest'];
const COLORS=['#d6a443','#559ee4','#53b59a','#a5b6cb','#8292a6'];
const PRESETS={
 standard:['Владелец','Администратор','Модератор','Участник','Гость'],
 office:['Директор','Руководитель','Менеджер','Сотрудник','Стажёр'],
 fantasy:['Король','Лорд','Рыцарь','Житель','Странник'],
 games:['Лидер','Офицер','Модератор','Игрок','Новичок'],
 kitchen:['Шеф-повар','Су-шеф','Старший повар','Повар','Стажёр'],
 undead:['Король-лич','Некромант','Рыцарь смерти','Скелет','Зомби'],
 cosmos:['Адмирал','Капитан','Офицер','Космонавт','Пассажир'],
 pirates:['Капитан','Квартирмейстер','Боцман','Матрос','Юнга'],
 sports:['Президент','Тренер','Капитан','Игрок','Зритель'],
 academy:['Архимаг','Магистр','Наставник','Адепт','Ученик'],
 cyberpunk:['Нетраннер','Оператор','Куратор','Хакер','Новичок']
};
const parse=JSON.parse, json=JSON.stringify;
function createRoleStore({db,sql,check,now}){
  db.exec(`CREATE TABLE IF NOT EXISTS group_roles230 (
    group_id TEXT NOT NULL REFERENCES groups230(id), id TEXT NOT NULL,
    name TEXT NOT NULL,color TEXT NOT NULL,rank INTEGER NOT NULL,
    label INTEGER NOT NULL CHECK(label IN(0,1)),rights TEXT NOT NULL,
    PRIMARY KEY(group_id,id)
  )`);
  if(!db.prepare('PRAGMA table_info(group_members230)').all().some(x=>x.name==='role_id'))
    db.exec('ALTER TABLE group_members230 ADD COLUMN role_id TEXT');
  const all=id=>sql('SELECT * FROM group_roles230 WHERE group_id=? ORDER BY rank DESC,id').all(id);
  const get=(group,id)=>sql('SELECT * FROM group_roles230 WHERE group_id=? AND id=?').get(group,id);
  const insert=(group,id,name,color,rank,label,rights)=>sql('INSERT INTO group_roles230 VALUES(?,?,?,?,?,?,?)').run(group,id,name,color,rank,label,json(rights));
  const baseline=rights=>[...rights,...(rights.includes('text')?['react','forward']:[])];
  const guestRights=rights=>rights.filter(r=>[...SEND,'react','forward'].includes(r));
  function init(g){
    if(get(g.id,'owner'))return;
    const rights=baseline(parse(g.rights));
    const acl=[ALL,ALL.filter(x=>x!=='roles'&&x!=='anonymous'),[...SEND,'react','forward','pin','delete_messages','remove','restrict'],rights,guestRights(rights)];
    BUILTINS.forEach((id,i)=>insert(g.id,id,PRESETS.standard[i],COLORS[i],[1000000,30000,20000,10000,0][i],i<3?1:0,acl[i]));
    // Preserve exact old admin authority, including implicit message rights.
    const oldAdmins=sql("SELECT * FROM group_members230 WHERE group_id=? AND role='admin'").all(g.id);
    const migrated=new Map();
    for(const m of oldAdmins){
      const explicit=parse(m.rights);
      const effective=ALL.filter(r=>explicit.includes(r)||SEND.includes(r)||['react','forward','bypass_slow'].includes(r)||['invite','pin','info'].includes(r)&&rights.includes(r));
      const key=json(effective);
      let id=migrated.get(key);
      if(!id){id=randomUUID();insert(g.id,id,'Администратор (прежний)',COLORS[1],30000,1,effective);migrated.set(key,id);}
      sql('UPDATE group_members230 SET role_id=? WHERE id=?').run(id,m.id);
    }
    sql("UPDATE group_members230 SET role_id=CASE WHEN role='owner' THEN 'owner' WHEN guest=1 THEN 'guest' ELSE 'member' END WHERE group_id=? AND role_id IS NULL").run(g.id);
  }
  db.transaction(()=>{for(const g of sql('SELECT id,rights FROM groups230').all())init(g);}).immediate();
  function role(m){
    if(!m)return null;
    // Identity constraints are stronger than customizable role metadata.
    const id=m.role==='owner'?'owner':m.guest?'guest':m.role_id||'member';
    return get(m.group_id,id)||null;
  }
  function permissions(m){
    if(!m?.active)return [];
    const r=role(m);if(!r)return [];
    if(m.role==='owner')return [...ALL];
    let rights=parse(r.rights);
    if(m.guest)rights=guestRights(rights);
    if(m.restricted_until===null||m.restricted_until>now())rights=rights.filter(x=>!parse(m.denied).includes(x));
    return rights;
  }
  const has=(m,right)=>permissions(m).includes(right);
  const lower=(m,r)=>!!r&&!!role(m)&&m.active&&r.rank<role(m).rank&&r.id!=='owner';
  const manage=(m,target)=>!!target&&target.id!==m.id&&lower(m,role(target));
  const subset=(m,rights)=>rights.every(r=>has(m,r));
  const dto=(r,includeRights=false)=>({id:r.id,name:r.name,color:r.color,rank:r.rank,showLabel:!!r.label,builtin:BUILTINS.includes(r.id),...(includeRights?{rights:parse(r.rights)}:{})});
  const validateRights=rights=>{
    check(Array.isArray(rights)&&rights.length<=ALL.length&&new Set(rights).size===rights.length&&rights.every(x=>ALL.includes(x)),'GROUP_RIGHTS');
    return ALL.filter(x=>rights.includes(x));
  };
  function fields(b,r=null){
    const name=b.name??r?.name,color=b.color??r?.color??COLORS[3],label=b.showLabel??(r?!!r.label:true);
    check(typeof name==='string'&&name.trim().length>0&&name.trim().length<=40&&!/[\x00-\x1f\x7f]/.test(name),'GROUP_TEXT');
    check(typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)&&typeof label==='boolean','GROUP_VALUE');
    return {name:name.trim(),color,label:Number(label),rights:validateRights(b.rights??(r?parse(r.rights):[]))};
  }
  function create(g,m,b){
    const f=fields(b),rs=all(g.id);
    check(rs.length<100,'GROUP_ROLE_LIMIT',409);
    check(subset(m,f.rights),'GROUP_FORBIDDEN',403);
    // Leave all existing placements intact; explicit owner reordering resolves ties.
    const rank=role(m).rank-1;
    check(rank>0,'GROUP_FORBIDDEN',403);
    const id=randomUUID();insert(g.id,id,f.name,f.color,rank,f.label,f.rights);return id;
  }
  function update(g,m,b){
    const r=get(g.id,b.roleId);
    check(r&&(r.id==='owner'?m.role==='owner':lower(m,r)),'GROUP_FORBIDDEN',403);
    const f=fields(b,r);
    if(r.id==='owner')check(f.rights.length===ALL.length,'GROUP_FORBIDDEN',403);
    if(r.id==='guest')check(guestRights(f.rights).length===f.rights.length,'GROUP_FORBIDDEN',403);
    check(subset(m,parse(r.rights))&&subset(m,f.rights),'GROUP_FORBIDDEN',403);
    sql('UPDATE group_roles230 SET name=?,color=?,label=?,rights=? WHERE group_id=? AND id=?').run(f.name,f.color,f.label,json(f.rights),g.id,r.id);
    // Never keep anonymous authorship after the right was revoked.
    if(!f.rights.includes('anonymous'))sql('UPDATE group_members230 SET anonymous=0 WHERE group_id=? AND role_id=?').run(g.id,r.id);
    if(r.id==='member')sql('UPDATE groups230 SET rights=? WHERE id=?').run(json(f.rights.filter(x=>[...SEND,'invite','pin','info'].includes(x))),g.id);
  }
  function remove(g,m,id){
    const r=get(g.id,id);
    check(r&&!BUILTINS.includes(id)&&lower(m,r)&&subset(m,parse(r.rights)),'GROUP_FORBIDDEN',403);
    check(!sql('SELECT 1 FROM group_members230 WHERE group_id=? AND role_id=? AND active=1').get(g.id,id),'GROUP_ROLE_IN_USE',409);
    sql("UPDATE group_members230 SET role_id=NULL WHERE group_id=? AND role_id=?").run(g.id,id);
    sql('DELETE FROM group_roles230 WHERE group_id=? AND id=?').run(g.id,id);
  }
  function reorder(g,m,ids){
    check(m.role==='owner','GROUP_FORBIDDEN',403);
    const expected=all(g.id).filter(r=>!['owner','guest'].includes(r.id)).map(r=>r.id);
    check(Array.isArray(ids)&&ids.length===expected.length&&new Set(ids).size===ids.length&&ids.every(x=>expected.includes(x)),'GROUP_VALUE');
    ids.forEach((id,i)=>sql('UPDATE group_roles230 SET rank=? WHERE group_id=? AND id=?').run((ids.length-i)*10000,g.id,id));
  }
  function preset(g,m,name){
    check(m.role==='owner','GROUP_FORBIDDEN',403);
    check(Object.hasOwn(PRESETS,name),'GROUP_VALUE');
    BUILTINS.forEach((id,i)=>sql('UPDATE group_roles230 SET name=?,color=? WHERE group_id=? AND id=?').run(PRESETS[name][i],COLORS[i],g.id,id));
  }
  function setBaseline(g,rights){
    const list=baseline(rights);
    sql("UPDATE group_roles230 SET rights=? WHERE group_id=? AND id='member'").run(json(list),g.id);
    sql("UPDATE group_roles230 SET rights=? WHERE group_id=? AND id='guest'").run(json(guestRights(list)),g.id);
  }
  return {init,role,permissions,has,manage,lower,subset,dto,all,get,create,update,remove,reorder,preset,setBaseline,validateRights};
}
module.exports={createRoleStore,ALL,ADMIN,SEND,PRESETS};
