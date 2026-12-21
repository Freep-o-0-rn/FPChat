'use strict';
require('dotenv').config();
const Database=require('better-sqlite3');
const {installRoles}=require('../src/account-roles200');
const [name,role,...extra]=process.argv.slice(2);
if(!name||!role||extra.length){
  console.error('node scripts/account-role200.cjs <login> <owner|admin|moderator|support|user>');
  process.exitCode=1;
}else{
  const db=new Database(process.env.DATABASE_PATH||'./data/chat.sqlite',{fileMustExist:true});
  try{
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='accounts200'").get())throw Error('Сначала запустите FPChat 200');
    const result=installRoles(db,require('../src/account-audit200').installAudit(db)).assign('server',name.replace(/^@/,'').toLowerCase(),role);
    console.log('@'+result.login+' — '+result.label);
  }catch(e){console.error(e.message);process.exitCode=1;}
  finally{db.close();}
}
