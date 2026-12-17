'use strict';
// Isolated emulator only. The workflow builds a disposable copy with a test
// certificate and a loopback endpoint. Never upload or distribute that copy.
const https=require('node:https'),fs=require('node:fs'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {randomBytes,createDecipheriv}=require('node:crypto');
const {setTimeout:sleep}=require('node:timers/promises');
const key=randomBytes(32),ticket=randomBytes(32).toString('base64url');
let writer=null,revision=0,first=false,moved=false,asleep=false,refuse=false,failed=false;
const server=https.createServer({key:fs.readFileSync('test.key'),cert:fs.readFileSync('test.pem')},(req,res)=>{
 let raw='';req.on('data',chunk=>{raw+=chunk;});
 req.on('end',()=>{
  try{
   assert.equal(req.url,'/api/location/android');assert.equal(req.method,'POST');
   const b=JSON.parse(raw);
   const reply={ok:true,remainingMs:600000,author:'Test sender',audience:'Test receiver'};
   if(refuse){res.writeHead(403);res.end();return;}
   assert.equal(b.token,['preview','claim'].includes(b.op)?ticket:writer);
   if(b.op==='claim'){writer=b.writer;revision++;}
   if(b.op==='update'){
    assert.equal(b.revision,revision);assert(!raw.includes('latitude'));
    const encrypted=Buffer.from(b.point.ciphertext,'base64');
    const cipher=createDecipheriv('aes-256-gcm',key,Buffer.from(b.point.iv,'base64'));
    cipher.setAuthTag(encrypted.subarray(-16));
    const p=JSON.parse(Buffer.concat([cipher.update(encrypted.subarray(0,-16)),cipher.final()]));
    if(Math.abs(p.latitude-55.01)<0.0002)first=true;
    if(asleep&&Math.abs(p.latitude-55.02)<0.0002)moved=true;
    reply.accepted=true;revision++;
   }
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({...reply,revision}));
  }catch{failed=true;res.writeHead(400);res.end();}
 });
});
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',timeout:30000});
const shell=(...args)=>adb('shell',...args);
async function waitFor(test,name,step=async()=>{}){
 for(let i=0;i<35;i++){
  if(failed)throw Error('Invalid request from app');
  if(test())return;
  await step();await sleep(1000);
 }
 throw Error('Timeout: '+name);
}
const sleeping=()=>/mWakefulness=(Asleep|Dozing)/.test(shell('dumpsys','power'));
async function run(){
 await new Promise(resolve=>server.listen(8843,'127.0.0.1',resolve));
 adb('install','-r','-g','app/build/outputs/apk/debug/app-debug.apk');
 shell('input','keyevent','KEYCODE_WAKEUP');
 shell('wm','dismiss-keyguard');
 shell('cmd','location','set-location-enabled','true');
 shell('am','start','-W','-a','android.intent.action.VIEW','-d','fpchatgps://share/',
   '-p','ru.fpchat.location','--es','ticket',ticket,'--es','key',key.toString('base64url'));
 await sleep(3000);
 shell('uiautomator','dump','/sdcard/gps-ui.xml');
 const xml=shell('cat','/sdcard/gps-ui.xml');
 const button=xml.match(/class="android.widget.Button"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
 if(!button)throw Error('Confirmation unavailable: '+[...xml.matchAll(/ text="([^"]+)"/g)].map(x=>x[1]).join(' '));
 assert.equal(writer,null);
 shell('input','tap',String((+button[1]+ +button[3])>>1),String((+button[2]+ +button[4])>>1));
 await waitFor(()=>!!writer,'consent');
 await waitFor(()=>first,'first encrypted fix',()=>adb('emu','geo','fix','82.91','55.01'));
 console.log('PASS explicit confirmation and initial encrypted GPS fix');
 shell('input','keyevent','KEYCODE_HOME');
 shell('input','keyevent','KEYCODE_SLEEP');
 await waitFor(sleeping,'screen off');
 asleep=true;
 await waitFor(()=>moved,'encrypted movement with screen off',()=>adb('emu','geo','fix','82.92','55.02'));
 assert(sleeping(),'screen woke before second fix');
 console.log('PASS GPS changed while app was backgrounded and Android screen stayed off');
 refuse=true;
 await waitFor(()=>!shell('dumpsys','activity','services','ru.fpchat.location').includes('ServiceRecord{'),
   'service exit on remote revocation',()=>adb('emu','geo','fix','82.93','55.03'));
 console.log('PASS service stopped on revocation');
}
run().catch(error=>{
 console.error(error.message.replaceAll(ticket,'[test]').replaceAll(key.toString('base64url'),'[test]'));
 process.exitCode=1;
}).finally(()=>{server.closeAllConnections();server.close();});
