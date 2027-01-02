'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),DB=require('better-sqlite3');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
process.env.FPCHAT_GROUPS230_DEV='1';

run(async({newClient,origin,temp,errors})=>{
  const p=await newClient(async page=>{await page.setViewportSize({width:390,height:844});await page.route('**/api/stickers221/klipy-config',r=>r.fulfill({json:{enabled:false}}));});
  p.setDefaultTimeout(20000);
  await p.goto(origin+'/account?mode=register');
  await wizard.fill(p,'Legacy Owner','legacyowner231','demo456','Какая была первая игра?','тестовая фраза');
  await p.click('button[type=submit]');await p.waitForURL(origin+'/',{timeout:30000});
  await p.waitForFunction(()=>window.FPGroups230?.enabled()&&!document.getElementById('bootHold152'));
  const principal=await p.evaluate(()=>getOrCreateDeviceId());
  const db=new DB(path.join(temp,'test.sqlite'));db.pragma('busy_timeout=5000');
  try{
    const fixture=async(label,legacy,mode='direct')=>{
      const room=await p.evaluate(async ({label,legacy,mode})=>{
        const deviceId=legacy?crypto.randomUUID():getOrCreateDeviceId(),secret='legacy231-'+crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
        const res=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:label,roomSecret:secret,mode206:mode,...recovery})});
        const data=await res.json();if(!res.ok)throw Error(JSON.stringify(data));
        STORAGE.set(STORAGE.roomState(data.publicId),{deviceId,secret,recoveryCode:recovery.recoveryCode,mode206:data.mode206,inviteLink:data.inviteLink});
        state.roomNames[data.publicId]=label;STORAGE.set(STORAGE.roomNames,state.roomNames);upsertChat(data.publicId,{mode206:data.mode206});
        return {id:data.publicId,deviceId,label};
      },{label,legacy,mode});
      if(legacy){
        // Recreate the historical 213 migration snapshot, not mutable
        // recovery records created by the forward request itself.
        db.prepare(`INSERT INTO avatar_room_proofs213
          SELECT r.id,p.id,p.device_id,c.recovery_salt,c.recovery_verifier
          FROM rooms r JOIN participants p ON p.room_id=r.id
          JOIN recovery c ON c.room_id=r.id AND c.device_id=p.device_id
          WHERE r.public_id=? AND p.device_id=?`).run(room.id,room.deviceId);
      }
      return room;
    };
    const source=await fixture('Legacy source 231',true),target=await fixture('Legacy target 231',true),priv=await fixture('Private 231',false,'private');
    assert.notEqual(source.deviceId,target.deviceId);assert.notEqual(source.deviceId,principal);
    const group=await p.evaluate(async()=>{await FPGroupCrypto230.identity();const {group}=await FPGroupCrypto230.call('create',{title:'Group 231 legacy',type:'open',history:'hidden'});await FPGroups230.refresh();return group;});
    const open=async r=>{await p.evaluate(id=>openChat(id),r.id);await p.waitForFunction(id=>state.roomId===id&&chatViewReadyRoomId===id&&state.ws?.readyState===1,r.id);};
    const openGroup=async()=>{await p.evaluate(id=>FPGroups230.open(id),group.id);await p.waitForFunction(()=>document.querySelector('#groupSendForm230')?.dataset.groupReady230==='1');};
    const message=t=>p.locator('#messages .msg,.fp-g230-feed .fp-g230-message').filter({has:p.getByText(t,{exact:true})});
    const select=async text=>{await message(text).last().locator('.bubble').click({button:'right'});await p.getByRole('button',{name:'Переслать',exact:true}).click();await p.locator('.fp-fwd214-list').waitFor();};
    const done=async()=>{
      await p.waitForFunction(()=>!localStorage.getItem('fpchat:forward214')||document.querySelector('#fp-fwd214-dock')?.textContent.includes('приостановлена'));
      if(await p.evaluate(()=>!!localStorage.getItem('fpchat:forward214'))){
        await p.locator('#fp-fwd214-dock button').click();
        throw Error(await p.locator('.fp-fwd214-panel').innerText());
      }
    };
    const requestProofs=[];
    p.on('request',req=>{if(req.url().includes('/forward214/send')||req.url().includes('/groups230/thread/send')){const body=req.postDataJSON();if(body?.forwardAuthority231)requestProofs.push(body.forwardAuthority231);}});
    await open(source);await p.fill('#msgInput','Legacy multi 231');await p.click('#sendBtn');await message('Legacy multi 231').waitFor();
    await select('Legacy multi 231');
    for(const label of [target.label,priv.label,group.title])await p.locator('.fp-fwd214-list').getByRole('button',{name:label,exact:true}).click();
    await p.locator('.fp-forward214-overlay .primary').click();
    await p.getByRole('button',{name:'Переслать · 3',exact:true}).click();await done();
    for(const room of [target,priv]){await open(room);await message('Legacy multi 231').waitFor();assert.equal(await message('Legacy multi 231').count(),1);}
    await openGroup();await message('Legacy multi 231').waitFor();
    assert.equal(requestProofs.length,3);assert(requestProofs.every(x=>x.principal===principal&&x.proofs.some(y=>y.roomId===source.id&&/^[a-f0-9]{64}$/.test(y.proof))));
    // Reverse route uses the target's independent room proof.
    await p.fill('#groupMsgInput230','Group legacy reverse 231');await p.click('#groupSendBtn230');await message('Group legacy reverse 231').waitFor();
    await select('Group legacy reverse 231');await p.locator('.fp-fwd214-list').getByRole('button',{name:target.label,exact:true}).click();
    await p.locator('.fp-forward214-overlay .primary').click();await p.locator('.fp-fwd214-bar').waitFor();await p.locator('#sendBtn').click();await done();
    await message('Group legacy reverse 231').waitFor();assert.equal(await message('Group legacy reverse 231').count(),1);
    assert(requestProofs.at(-1).proofs.some(x=>x.roomId===target.id));
    const metrics=await p.evaluate(()=>FPRuntime169.loading.report().records.filter(r=>['group-open','group-sync','group-send'].includes(r.kind)));
    assert(metrics.some(r=>r.status==='ok'&&r.points['key-ready']!==undefined&&r.points['history-ready']!==undefined));
    assert(metrics.some(r=>r.kind==='group-send'&&r.status==='ok'&&r.points['response-ready']!==undefined));
    assert.deepEqual(errors,[]);
    console.log('PASS 231 browser actual legacy cross-ID multi-target forwarding, reverse group to room, no duplicates, and group loading diagnostics');
  }finally{db.close();}
}).catch(error=>{console.error(error);process.exitCode=1;});
