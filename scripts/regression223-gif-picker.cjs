'use strict';
const assert=require('node:assert/strict'),{run}=require('./browser-harness174.cjs');
const gif=Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64');
const fixture=id=>({slug:id,title:'GIF '+id,file:{sm:{gif:{url:'https://static.klipy.com/'+id+'.gif',width:100,height:100},jpg:{url:'https://static.klipy.com/'+id+'.jpg'}},hd:{gif:{url:'https://static.klipy.com/'+id+'.gif',width:180,height:120}}}});
async function createRoom(page){
 return page.evaluate(async()=>{
   const deviceId=getOrCreateDeviceId(),secret=crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
   const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,roomSecret:secret,displayName:state.nick,mode206:'private-sync',...recovery})});
   const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));
   STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,mode206:'private-sync'});upsertChat(d.publicId,{mode206:'private-sync'});await openChat(d.publicId);return d.publicId;
 });
}
run(async({newClient,errors})=>{
 const requests=[],mediaRequests=[];
 const p=await newClient(async p=>{
   await p.setViewportSize({width:390,height:844});
   await p.route('**/api/stickers221/klipy-config',r=>r.fulfill({json:{enabled:true,key:'TEST_CLIENT',sandbox:true}}));
   await p.route('https://api.klipy.com/**',async r=>{
     const u=new URL(r.request().url()),endpoint=u.pathname.split('/').at(-1),page=Number(u.searchParams.get('page')||1);requests.push({endpoint,page,q:u.searchParams.get('q'),slugs:u.searchParams.get('slugs')});
     const items=endpoint==='items'?u.searchParams.get('slugs').split(',').map(id=>{
       const item=fixture(id);
       if(id==='fallback-hd'||id==='all-fail'){
         item.file.hd.gif.url='https://static.klipy.com/'+id+'-hd.gif';
         item.file.md={gif:{url:'https://static.klipy.com/'+id+'-md.gif',width:80,height:300}};
         item.file.sm.gif.width=50;item.file.sm.gif.height=200;
       }
       if(id==='legacy-alias'||id.startsWith('partial-legacy'))delete item.slug;
       return item;
     }):Array.from({length:page===3?8:24},(_,i)=>fixture((u.searchParams.get('q')||'trend')+'-'+page+'-'+i));
     await r.fulfill({headers:{'access-control-allow-origin':'*'},json:{result:true,data:{data:items,has_next:page<3}}});
   });
   await p.route('https://static.klipy.com/**',r=>{mediaRequests.push(r.request().url());if(/fallback-hd-(hd|md)\.gif|all-fail/.test(r.request().url()))return r.fulfill({status:404,body:'not found'});return r.fulfill({contentType:'image/gif',body:gif});});
 });
 await p.waitForFunction(()=>window.FPExpressions221);
 await p.evaluate(()=>{window.confirm=()=>{throw Error('Unexpected GIF confirmation');};});
 const room=await createRoom(p);await p.waitForSelector('#msgInput');
 const input=p.locator('#msgInput');await input.fill('Черновик');await input.evaluate(n=>n.setSelectionRange(2,2));
 const toggle=p.locator('.composer-emoji'),panel=p.locator('.fp-expression221'),tab=x=>p.locator('.fp-expression221-switch').getByRole('button',{name:x,exact:true});
 await toggle.click();await panel.waitFor();assert.equal(await tab('Эмодзи').getAttribute('class'),'fp-expression221-button selected');
 await p.locator('.fp-expression221-emoji').first().click();assert.match(await input.inputValue(),/^Че😀рновик$/);
 await toggle.click();await p.waitForFunction(()=>document.activeElement?.id==='msgInput');await panel.waitFor({state:'detached'});
 await toggle.click();await panel.waitFor();assert.match(await input.inputValue(),/^Че😀рновик$/);
 assert.equal(await tab('Эмодзи').getAttribute('class'),'fp-expression221-button selected');
 await tab('GIF').click();await p.locator('.fp-expression221-grid.gif button').first().waitFor();
 const geometry=await p.evaluate(()=>{
  const g=document.querySelector('.fp-expression221-grid.gif'),tiles=[...g.children].slice(0,3),box=n=>n.getBoundingClientRect(),r=box(g),a=box(tiles[0]),b=box(tiles[1]),c=box(tiles[2]),panel=box(document.querySelector('.fp-expression221')),foot=box(document.querySelector('.fp-expression221-foot'));
  return {grid:r.width,tile:a.width,gap:b.left-a.right,rest:r.right-c.right,img:box(tiles[0].querySelector('img')).width,panel:panel.height,footer:panel.bottom-foot.bottom};
 });
 assert(geometry.tile>100&&geometry.gap>=4&&geometry.gap<=7&&Math.abs(geometry.rest)<2&&Math.abs(geometry.img-geometry.tile)<2,JSON.stringify(geometry));
 assert(geometry.panel>=325&&geometry.footer>=9,JSON.stringify(geometry));
 assert.equal(await p.getByRole('button',{name:'Ещё',exact:true}).count(),0);
 assert.equal(await requests.filter(r=>r.endpoint==='trending'&&r.page===1).length,1);
 const body=p.locator('.fp-expression221-body');
 for(let pg=2;pg<=3;pg++){
   await body.evaluate(n=>n.scrollTop=n.scrollHeight);
   await p.waitForFunction(pg=>document.querySelectorAll('.fp-expression221-grid.gif button').length>=(pg===2?48:56),pg);
 }
 await body.evaluate(n=>n.scrollTop=n.scrollHeight);await p.waitForTimeout(150);
 assert.deepEqual(requests.filter(r=>r.endpoint==='trending').map(r=>r.page),[1,2,3]);
 await p.locator('.fp-expression221-search input').fill('cat');await p.locator('.fp-expression221-search input').fill('cats');
 await p.getByRole('button',{name:'GIF cats-1-0',exact:true}).waitFor();assert.deepEqual(requests.filter(r=>r.endpoint==='search').map(r=>r.q),['cats']);
 await p.getByRole('button',{name:'GIF cats-1-0',exact:true}).click();
 await p.waitForFunction(()=>document.querySelector('.msg[data-expression221=klipy] .fp221-external-gif[src]')?.naturalWidth>0);
 assert.equal(await panel.count(),1);assert.equal(await tab('GIF').getAttribute('class'),'fp-expression221-button selected');
 assert.equal(await input.inputValue(),'Че😀рновик');assert.equal(await p.getByRole('button',{name:'Открыть GIF · KLIPY',exact:true}).count(),0);
 console.log('PASS 223: no confirmation, full cell layout, compact height, auto pagination, debounced search, auto visible sent GIF and retained panel/draft');
 // Full mode, then single back collapses; native keyboard switch must return to emoji.
 await p.getByRole('button',{name:'Развернуть на весь экран',exact:true}).click();await p.waitForSelector('.fp-expression221-full');
 await p.evaluate(()=>handleAndroidBackNavigation());assert.equal(await p.locator('.fp-expression221-full').count(),0);
 await toggle.click();await panel.waitFor({state:'detached'});await toggle.click();await panel.waitFor();assert.equal(await tab('Эмодзи').getAttribute('class'),'fp-expression221-button selected');
 await p.evaluate(()=>handleAndroidBackNavigation());await panel.waitFor({state:'detached'});
 // The app settings are the persisted preference; loading a referenced GIF
 // with it off must not request the provider until a deliberate click.
 await p.evaluate(()=>setView('settings'));await p.getByRole('button',{name:'Данные и кэш',exact:true}).click();
 const setting=p.locator('#fpAutoloadGIF223');assert(await setting.isChecked());await setting.evaluate(n=>{n.checked=false;n.dispatchEvent(new Event('change'));});
 assert.equal(await p.evaluate(()=>FPExpressions221.autoloadGIF()),false);
 const disabledCount=requests.filter(r=>r.endpoint==='items').length;
 await p.evaluate(id=>openChat(id),room);await p.waitForSelector('#msgInput');
 await p.waitForSelector('.msg[data-expression221=klipy] .fp223-gif-action:not([hidden])');
 await p.waitForTimeout(100);
 const before=requests.filter(r=>r.endpoint==='items').length;assert.equal(before,disabledCount);
 await p.getByRole('button',{name:'Загрузить GIF',exact:true}).last().click();
 await p.waitForSelector('.msg[data-expression221=klipy] .fp221-external-gif[src]');
 assert.equal(requests.filter(r=>r.endpoint==='items').length,before+1);
 // Even with automatic chat downloads disabled, explicit catalog use works.
 await toggle.click();await tab('GIF').click();await p.locator('.fp-expression221-grid.gif button').first().waitFor();
 assert.equal(await p.evaluate(()=>FPExpressions221.autoloadGIF()),false);
 const at=await p.evaluate(()=>performance.timeOrigin);
 await p.evaluate(()=>handleAndroidBackNavigation());assert.equal(await p.evaluate(()=>performance.timeOrigin),at);
 await p.reload();await p.waitForFunction(()=>window.FPExpressions221&&window.FPViewport173&&typeof openChat==='function'&&!document.getElementById('bootHold152'));assert.equal(await p.evaluate(()=>FPExpressions221.autoloadGIF()),false);
 console.log('PASS 223: real settings navigation, persistent device preference, manual GIF load, independent explicit catalog, full/back and reload');
 // Simulate a keyboard-sized visual viewport without changing the layout
 // viewport (iOS-like). The native and custom slots cannot double-stack.
 await p.evaluate(id=>openChat(id),room);await p.waitForSelector('#msgInput');
 await input.focus();
 await p.evaluate(()=>{
   Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>window.__kbd223});
   window.__kbd223=530;visualViewport.dispatchEvent(new Event('resize'));
 });
 await p.waitForFunction(()=>Math.abs(document.getElementById('appRoot').clientHeight-530)<=2);
 const bottom=()=>p.evaluate(()=>document.getElementById('sendForm').getBoundingClientRect().bottom);
 const nativeBottom=await bottom();await toggle.click();await panel.waitFor();
 await p.evaluate(()=>{window.__kbd223=844;visualViewport.dispatchEvent(new Event('resize'));});
 await p.waitForFunction(()=>document.getElementById('appRoot').clientHeight>=840);
 const pickerBottom=await bottom();assert(Math.abs(pickerBottom-nativeBottom)<65,JSON.stringify({nativeBottom,pickerBottom}));
 await toggle.click();
 await p.evaluate(()=>{window.__kbd223=530;visualViewport.dispatchEvent(new Event('resize'));});
 await panel.waitFor({state:'detached'});assert(Math.abs(await bottom()-nativeBottom)<20);
 await p.evaluate(()=>{delete visualViewport.height;visualViewport.dispatchEvent(new Event('resize'));document.getElementById('msgInput').blur();});
 await p.waitForFunction(()=>document.getElementById('appRoot').clientHeight>=840);
 console.log('PASS 223: simulated native keyboard slot handoff in both directions');
 // Simultaneously visible identical slugs share one lookup; a second distinct
 // slug is resolved in that same batch without persisting provider content.
 const count=requests.length;
 await p.evaluate(()=>{
   FPExpressions221.setAutoloadGIF(true);
   const box=document.getElementById('messages'),view=captureRoomView170();
   for(const slug of ['batch-same','batch-same','batch-other']){
     const row=document.createElement('div');row.className='msg bubble-wrap';row.dataset.testBatch223='1';
     const label=document.createElement('div');label.className='message-text';row.append(label);box.append(row);
     FPExpressions221.decorate(row,{type:'text'},'[FPChat221:'+JSON.stringify({kind:'klipy',id:slug,pack:''})+']',view);
   }
   box.scrollTop=box.scrollHeight;
 });
 await p.waitForFunction(()=>document.querySelectorAll('[data-test-batch223] .fp221-external-gif[src]').length===3);
 const batches=requests.slice(count).filter(r=>r.endpoint==='items'&&r.slugs.includes('batch-'));
 assert.equal(batches.length,1);assert.deepEqual(batches[0].slugs.split(',').filter(s=>s.startsWith('batch-')).sort(),['batch-other','batch-same']);
 console.log('PASS 223: simultaneous visible KLIPY references batched and deduplicated');
 // Returning to a room can expose several existing GIF references at once.
 // Legacy provider aliases may have no canonical slug in a multi-item response.
 const startPartial=requests.length;
 await p.evaluate(()=>{
   const box=document.getElementById('messages'),view=captureRoomView170();
   box.querySelectorAll('[data-test-batch223]').forEach(n=>n.remove());
   for(const slug of ['partial-legacy-a','partial-legacy-a','partial-normal']){
     const row=document.createElement('div');row.className='msg bubble-wrap';row.dataset.testBatch223='1';
     row.innerHTML='<div class="bubble"><div class="message-text"></div></div>';box.append(row);
     FPExpressions221.decorate(row,{type:'text'},'[FPChat221:'+JSON.stringify({kind:'klipy',id:slug,pack:''})+']',view);
   }
   box.scrollTop=box.scrollHeight;
 });
 await p.waitForFunction(()=>[...document.querySelectorAll('[data-test-batch223] .fp221-external-gif')].filter(n=>!n.hidden&&n.naturalWidth>0).length===3,null,{timeout:12000});
 const partial=requests.slice(startPartial).filter(r=>r.endpoint==='items'&&r.slugs.includes('partial-'));
 assert.equal(partial.length,2);
 assert.deepEqual(partial[0].slugs.split(',').sort(),['partial-legacy-a','partial-normal']);
 assert.equal(partial[1].slugs,'partial-legacy-a');
 console.log('PASS 227.1: unmatched legacy alias in a batch recovered automatically, with a single deduplicated fallback');
 // Build 224: the server can return unusable variants, or a single legacy
 // reference without a canonical slug. Both recover without provider storage.
 await p.evaluate(()=>{
   const box=document.getElementById('messages'),view=captureRoomView170();
   box.querySelectorAll('[data-test-batch223]').forEach(n=>n.remove());
   const row=document.createElement('div');row.className='msg bubble-wrap';row.id='fallback224';
   row.innerHTML='<div class="bubble"><div class="message-text"></div></div>';box.append(row);
   FPExpressions221.decorate(row,{type:'text'},'[FPChat221:'+JSON.stringify({kind:'klipy',id:'fallback-hd',pack:''})+']',view);box.scrollTop=box.scrollHeight;
 });
 await p.waitForFunction(()=>document.querySelector('#fallback224 img')?.naturalWidth>0);
 assert.match(await p.locator('#fallback224 img').getAttribute('src'),/fallback-hd\.gif$/);
 assert.equal(await p.locator('#fallback224 .fp223-gif-action:visible').count(),0);
 assert(mediaRequests.some(u=>u.endsWith('fallback-hd-hd.gif'))&&mediaRequests.some(u=>u.endsWith('fallback-hd-md.gif')));
 await p.evaluate(()=>{
   const box=document.getElementById('messages'),view=captureRoomView170();
   document.getElementById('fallback224').remove();
   const row=document.createElement('div');row.className='msg bubble-wrap';row.id='failed224';
   row.innerHTML='<div class="bubble"><div class="message-text"></div></div>';box.append(row);
   FPExpressions221.decorate(row,{type:'text'},'[FPChat221:'+JSON.stringify({kind:'klipy',id:'all-fail',pack:''})+']',view);box.scrollTop=box.scrollHeight;
 });
 await p.locator('#failed224').getByRole('button',{name:'Повторить',exact:true}).waitFor();
 const failedGeometry=await p.locator('#failed224 .fp223-gif-action').evaluate(n=>({w:n.clientWidth,scroll:n.scrollWidth,height:n.clientHeight}));
 assert(failedGeometry.w>=80&&failedGeometry.scroll<=failedGeometry.w+1,JSON.stringify(failedGeometry));
 await p.evaluate(()=>{
   const box=document.getElementById('messages'),view=captureRoomView170();
   document.getElementById('failed224').remove();
   const row=document.createElement('div');row.className='msg bubble-wrap';row.id='legacy224';
   row.innerHTML='<div class="bubble"><div class="message-text"></div></div>';box.append(row);
   FPExpressions221.decorate(row,{type:'text'},'[FPChat221:'+JSON.stringify({kind:'klipy',id:'legacy-alias',pack:''})+']',view);box.scrollTop=box.scrollHeight;
 });
 await p.waitForFunction(()=>document.querySelector('#legacy224 img')?.naturalWidth>0);
 console.log('PASS 224: real decoded GIF after HD/MD failures, non-clipped retry, single legacy reference without slug');
 assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
