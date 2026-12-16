'use strict';
// Explicit operator action only. Never imported by the launcher or updater.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const dotenv=require('dotenv');
const {configuration}=require('../src/domain-migration195');
const campaign=Object.freeze({
  FPCHAT_MIGRATION_ENABLED:'1',
  FPCHAT_MIGRATION_AUTO:'1',
  FPCHAT_MIGRATION_ID:'fpchat-domain-2027',
  FPCHAT_MIGRATION_FROM:'https://chat.freep0rndeveloper.website',
  FPCHAT_MIGRATION_TO:'https://fpchat.ru',
  FPCHAT_MIGRATION_AT:'2027-02-04T00:00:00+07:00',
  FPCHAT_MIGRATION_END:'2027-02-05T00:00:00+07:00'
});
function enable(root,now=Date.now(),env=process.env){
  if(now>=configuration(campaign).end)throw Error('Срок кампании истёк.');
  const file=path.join(root,'.env');
  const read=()=>fs.existsSync(file)?fs.readFileSync(file):null;
  if(fs.existsSync(file)&&!fs.lstatSync(file).isFile())throw Error('Ожидался обычный файл .env.');
  const original=read();
  const raw=original?.toString('utf8')||'';
  if(raw.includes('\0')||original&&!Buffer.from(raw).equals(original))throw Error('Проверьте кодировку .env. Требуется UTF-8.');
  const old=dotenv.parse(raw);
  const eol=raw.includes('\r\n')?'\r\n':'\n';
  let output=raw;
  for(const [key,value] of Object.entries(campaign)){
    if(env[key]!==undefined&&env[key]!==value)throw Error('Конфликт переменной среды '+key);
    const re=new RegExp('^([ \\t\\uFEFF]*(?:export[ \\t]+)?'+key+'[ \\t]*=[ \\t]*)([^\\r\\n]*)','gm');
    const matches=[...output.matchAll(re)];
    if(matches.length!==Number(old[key]!==undefined))throw Error('Неоднозначная запись '+key+' в .env.');
    if(old[key]===value)continue;
    if(old[key]===undefined){
      if(output&&!output.endsWith('\n'))output+=eol;
      output+=key+'='+value+eol;
    }else if((key==='FPCHAT_MIGRATION_ENABLED'||key==='FPCHAT_MIGRATION_AUTO')&&old[key]==='0'){
      const entry=matches[0];
      if(!/^(?:0|"0"|'0')([ \t]*(?:#.*)?)$/.test(entry[2]))throw Error('Проверьте '+key+' в .env.');
      output=output.slice(0,entry.index)+entry[1]+entry[2].replace(/^(?:0|"0"|'0')/,'1')+output.slice(entry.index+entry[0].length);
    }else throw Error('В .env уже указана другая настройка '+key+'. Проверьте действующую кампанию.');
  }
  const parsed=dotenv.parse(output);
  const expected={...old,...campaign};
  if(Object.keys(parsed).length!==Object.keys(expected).length||Object.keys(expected).some(k=>parsed[k]!==expected[k])||
      !configuration(parsed)?.automatic)throw Error('Проверка .env не прошла.');
  if(output===raw)return false;
  const id=crypto.randomUUID();
  const temporary=path.join(root,'.env.'+id+'.tmp');
  try{
    fs.writeFileSync(temporary,output,{flag:'wx',mode:0o600});
    if(original){
      fs.mkdirSync(path.join(root,'data'),{recursive:true});
      fs.writeFileSync(path.join(root,'data','.env.before-migration195-'+id),original,{flag:'wx',mode:0o600});
    }
    const latest=read();
    if(original?!latest?.equals(original):latest!==null)throw Error('Файл .env изменился во время подготовки.');
    fs.renameSync(temporary,file);
  }finally{fs.rmSync(temporary,{force:true});}
  return true;
}
if(require.main===module){
  try{
    const changed=enable(path.resolve(__dirname,'..'));
    console.log(changed?'Настройки переезда сохранены в .env.':'Настройки переезда уже включены в .env.');
    console.log('Запустите заново FPChat через start_chat.bat. Автопереезд 04.02.2027 в 00:00 по Новосибирску.');
  }catch(error){
    console.error('Не удалось включить переезд в .env.',error.message);
    process.exitCode=1;
  }
}
module.exports={enable};
