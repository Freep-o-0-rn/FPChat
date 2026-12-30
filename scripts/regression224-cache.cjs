'use strict';
const assert=require('node:assert/strict'),{run}=require('./browser-harness174.cjs');
run(async({newClient,errors})=>{
 const page=await newClient();
 const state=await page.evaluate(async()=>{
  const cache=await caches.open(FPStorage167.cacheName),metaKey='fpchat:storage:cache-meta167';
  const url=(id,endpoint='blob')=>location.origin+'/api/media/'+id+'/'+endpoint+'?deviceId=224';
  const put=async(id,body,endpoint='blob',headers={})=>cache.put(url(id,endpoint),new Response(body,{headers}));
  const item=(id,mime='image/png')=>({public_id:id,media_kind:'image',mime_type:mime});
  const code=kind=>'[FPChat221:'+JSON.stringify({kind,id:'asset',pack:''})+']';
  await put('old-sticker','sticker');await put('old-sticker','thumb','thumb');
  await put('old-gif','animated');await put('normal','photo');
  FPStorage167.rememberMediaList([item('old-sticker','image/gif')],code('sticker'));
  FPStorage167CacheFix.rememberMediaList([item('old-sticker','image/gif')],code('sticker'));
  FPStorage167.rememberMediaList([item('old-gif','image/gif')]);
  FPStorage167.rememberMediaList([item('normal')]);
  // Legacy inventory cannot downgrade a known sticker to image/gif.
  FPStorage167.rememberMediaList([item('old-sticker','image/gif')]);
  FPStorage167CacheFix.rememberMediaList([item('old-sticker','image/gif')]);
  await FPStorage167CacheFix.repair();
  const first=await FPStorage167.getStats();
  localStorage.setItem('fpchat:224-test-draft','preserved');
  const clear=await FPStorage167.clearCache(['gif']);
  const remain=await FPStorage167.getStats();
  const oldMeta=JSON.parse(localStorage.getItem(metaKey));
  return {first,clear,remain,stickerKind:oldMeta[url('old-sticker')].kind,draft:localStorage.getItem('fpchat:224-test-draft'),defaultLimit:FPStorage167.getLimitMiB()};
 });
 assert.equal(state.first.categories.sticker.bytes,12);assert.equal(state.first.categories.sticker.count,2);
 assert.equal(state.first.categories.gif.bytes,8);assert.equal(state.first.categories.image.bytes,5);
 assert.equal(state.first.totalBytes,25);assert.equal(state.clear.deleted,1);assert.equal(state.remain.totalBytes,17);
 assert.equal(state.stickerKind,'sticker');assert.equal(state.draft,'preserved');assert.equal(state.defaultLimit,0);
 console.log('PASS 224: managed legacy bytes counted from existing streams, sticker/GIF classification and selective clear');
 const eviction=await page.evaluate(async()=>{
  await FPStorage167.clearCache(['image','sticker','gif','file','audio','video']);
  const cache=await caches.open(FPStorage167.cacheName),key='fpchat:storage:cache-meta167',bytes=90*1024*1024;
  const url=id=>location.origin+'/api/media/'+id+'/blob?deviceId=224';
  // Synthetic Content-Length models six 90-MiB responses without allocating
  // 540 MiB in the test browser. The selected limit is the real 500-MiB option.
  for(const id of ['recently-read','least-recent','newer1','newer2','newer3','newest'])await cache.put(url(id),new Response('encrypted',{headers:{'content-length':String(bytes)}}));
  const meta={},now=Date.now()-10000;
  for(const [i,id] of ['recently-read','least-recent','newer1','newer2','newer3','newest'].entries())meta[url(id)]={publicId:id,endpoint:'blob',kind:'file',bytes,bytesVerified:true,cachedAt:now+i,lastAccessAt:now+i};
  localStorage.setItem(key,JSON.stringify(meta));
  await (await fetch(url('recently-read'))).text();await FPNetwork171.waitForMediaCacheIdle();
  const accessed=JSON.parse(localStorage.getItem(key))[url('recently-read')];
  FPStorage167.setLimitMiB(500);
  await FPStorage167.enforceLimit();
  const keys=(await cache.keys()).map(r=>r.url);
  return {keys,accessed,old:now,stats:await FPStorage167.getStats(),guard:FPStorage167ClearGuard.isClearing()};
 });
 assert.equal(eviction.keys.length,5);assert(eviction.keys.some(k=>k.includes('recently-read')));assert(!eviction.keys.some(k=>k.includes('least-recent')));
 assert.equal(eviction.accessed.cachedAt,eviction.old);assert(eviction.accessed.lastAccessAt>eviction.old);
 assert.equal(eviction.stats.totalBytes,450*1024*1024);assert.equal(eviction.guard,false);
 await page.evaluate(()=>setView('settings'));await page.getByRole('button',{name:'Данные и кэш',exact:true}).click();
 await page.locator('#fpStorage224Limit').waitFor();assert.equal(await page.locator('#fpStorage224Limit').inputValue(),'500');
 await page.locator('#fpStorage224Limit').selectOption('1024');await page.reload();
 await page.waitForFunction(()=>window.FPStorage167&&FPStorage167.getLimitMiB()===1024);
 console.log('PASS 224: LRU removes least-recent copy, leaves accessed copy and creation time, settings persist');
 assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
