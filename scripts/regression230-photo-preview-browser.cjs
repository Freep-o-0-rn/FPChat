'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs'),wizard=require('./account-registration-steps.cjs');
process.env.FPCHAT_GROUPS230_DEV='1';

run(async({browser,origin,errors})=>{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/stickers221/klipy-config',r=>r.fulfill({json:{enabled:false}}));
  await page.goto(origin+'/account?mode=register');
  await wizard.fill(page,'PreviewOwner','previewowner230','demo456','Какая была первая игра?','тестовая фраза');
  await page.click('button[type=submit]');await page.waitForURL(origin+'/',{timeout:30000});
  await page.waitForFunction(()=>window.FPGroups230?.enabled()&&!document.getElementById('bootHold152'));
  await page.evaluate(()=>FPGroupCrypto230.identity());
  const group=await page.evaluate(async()=>(await FPGroupCrypto230.call('create',{title:'PreviewGroup230',type:'private',history:'hidden'})).group.id);
  const create=mode=>page.evaluate(async mode=>{
    const deviceId=getOrCreateDeviceId(),secret='preview230-'+crypto.randomUUID(),recovery=await buildRecoveryPayload(generateRecoveryCode(),secret);
    const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,displayName:'PreviewOwner',roomSecret:secret,mode206:mode,...recovery})});
    const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));
    STORAGE.set(STORAGE.roomState(d.publicId),{secret,deviceId,inviteLink:d.inviteLink,mode206:d.mode206});
    upsertChat(d.publicId,{mode206:d.mode206});return d.publicId;
  },mode);
  const direct=await create('direct'),priv=await create('private');
  const root=page.locator('#mediaPreviewRoot'),grid=root.locator('.media-preview-grid');
  const file=async(w,h,name)=>{
    const data=await page.evaluate(({w,h})=>{
      const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');
      ctx.fillStyle='#efe8d5';ctx.fillRect(0,0,w,h);
      for(let x=0;x<w;x+=24){ctx.fillStyle=x%48?'#127b9b':'#e7b152';ctx.fillRect(x,0,12,h);}
      ctx.fillStyle='#18273a';ctx.font='bold 80px sans-serif';ctx.fillText('FPChat Photo Preview',20,120);return c.toDataURL('image/png').split(',')[1];
    },{w,h});
    return {name,mimeType:'image/png',buffer:Buffer.from(data,'base64')};
  };
  const photos=[await file(2400,1600,'landscape.png'),await file(1600,2400,'portrait.png'),await file(4000,1000,'panorama.png'),await file(1000,4000,'tall.png')];
  async function ready(count){
    await page.waitForFunction(count=>{
      const imgs=[...document.querySelectorAll('#mediaPreviewRoot .media-preview-item img')];
      return mediaPreviewState?.items.length===count&&!mediaPreviewState.preparing&&imgs.every(img=>img.complete&&img.naturalWidth>0)&&imgs.length===count;
    },count);
  }
  async function metrics(){
    return page.evaluate(async()=>{
      const grid=document.querySelector('#mediaPreviewRoot .media-preview-grid'),g=grid.getBoundingClientRect();
      const visual=[...grid.querySelectorAll('.media-preview-item')].map((tile,i)=>{
        const img=tile.querySelector('img'),t=tile.getBoundingClientRect(),r=img.getBoundingClientRect(),it=mediaPreviewState.items[i],fit=getComputedStyle(img).objectFit;
        const x=img.naturalWidth,y=img.naturalHeight,scale=Math.min(r.width/x,r.height/y,fit==='scale-down'?1:Infinity);
        return {original:[it.width,it.height],decoded:[x,y],fit,painted:[x*scale,y*scale],box:[r.width,r.height],tile:[t.width,t.height],top:t.top,bottom:t.bottom,
          complete:img.complete,url:img.src};
      });
      const transmitted=await Promise.all(mediaPreviewState.items.map(async it=>{
        const blob=await createImageBitmap(it.thumbnailBlob);const size=[blob.width,blob.height];blob.close();
        return size;
      }));
      return {grid:[g.width,g.height],scroll:[grid.scrollWidth,grid.scrollHeight],gridTop:g.top,gridBottom:g.bottom,visual,transmitted,dpr:devicePixelRatio};
    });
  }
  function validate(m,single){
    assert(m.grid[0]<=720.5,JSON.stringify(m));
    assert(m.scroll[0]<=m.grid[0]+2,JSON.stringify(m));
    if(single){
      assert(m.grid[0]<=480.5,JSON.stringify(m));
      assert(m.scroll[1]<=m.grid[1]+2,'A single photo must be visible without vertical scrolling '+JSON.stringify(m));
    }
    for(const [i,v] of m.visual.entries()){
      assert(['contain','scale-down'].includes(v.fit),'Preview must fit rather than crop the original '+JSON.stringify(v));
      assert(Math.abs(v.decoded[0]/v.decoded[1]-v.original[0]/v.original[1])<.01,JSON.stringify(v));
      assert.equal(Math.max(...v.decoded),1440,'Local preview must have more detail than transport thumbnail');
      assert.equal(Math.max(...m.transmitted[i]),480,'Transport thumbnail size must stay the same');
      assert(Math.max(...v.painted)<=Math.max(...v.decoded)+1,'Do not enlarge the preview beyond its source');
      assert(v.tile[0]>0&&v.tile[1]>0&&v.box[0]>0&&v.box[1]>0,JSON.stringify(v));
      if(single)assert(v.top>=m.gridTop-1&&v.bottom<=m.gridBottom+1,JSON.stringify(m));
      assert(Math.max(...v.decoded)+1>=Math.max(...v.painted)*Math.min(3,m.dpr),'Preview resolution must cover the visible image at high DPR');
    }
  }
  for(const [mode,id] of [['direct',direct],['private',priv],['group',group]]){
    await page.evaluate(async({mode,id})=>mode==='group'?FPGroups230.open(id):openChat(id),{mode,id});
    const input=page.locator(mode==='group'?'#groupMediaInput230':'#mediaFileInput');
    await input.waitFor({state:'attached'});
    if(mode==='group')await page.waitForFunction(()=>document.querySelector('#groupSendForm230')?.dataset.groupReady230==='1');
    await input.setInputFiles(photos[mode==='private'?1:0]);
    await ready(1);
    const narrow=await metrics();
    validate(narrow,true);
    await root.locator('.media-caption-input').fill('Caption');
    await root.locator('.fp-media212-picker').setInputFiles(photos.slice(1));
    await ready(4);validate(await metrics(),false);
    await page.setViewportSize({width:1100,height:760});
    validate(await metrics(),false);
    if(mode==='group'){
      // Delete back to a single ultra-tall photo on a widescreen viewport.
      for(let n=4;n>1;n--){await root.locator('[data-remove="0"]').click();await ready(n-1);}
      validate(await metrics(),true);
    }
    await root.locator('.fp-media212-minimize').click();
    await page.locator('#fp-media212-dock').getByRole('button',{name:'Развернуть'}).click();await ready(mode==='group'?1:4);
    validate(await metrics(),mode==='group');
    assert.equal(await root.locator('.media-caption-input').inputValue(),'Caption');
    await root.locator('.fp-media212-discard').click();
    await root.locator('.media-preview-overlay').waitFor({state:'detached'});
    await page.setViewportSize({width:390,height:844});
    console.log('PASS 230.0.9 proportional high-DPI photo preview, unchanged transport thumbnails and draft in '+mode);
  }
  assert.deepEqual(errors,[]);
}).catch(e=>{console.error(e);process.exitCode=1;});
