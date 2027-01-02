'use strict';
// Exercise the production renderer and styles in a small isolated browser
// fixture, and compare rendered pixels, not just the presence of CSS rules.
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
run(async({browser,origin})=>{
  const page=await browser.newPage({viewport:{width:430,height:844},deviceScaleFactor:3});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(origin+'/__tail2311',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><html><head><meta charset="utf-8">
    <link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/groups230.css">
    <link rel="stylesheet" href="/appearance215.css"><link rel="stylesheet" href="/glass202.css">
    <script src="/appearance215.js"></script><script src="/chat-presentation230.js"></script>
    <style>body{margin:0}body #appRoot{display:block;position:static;padding:14px 20px;height:auto;width:100%;min-width:0;max-width:100%;box-sizing:border-box;overflow:visible;background:transparent}
    .fixture{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;padding:8px;background:#8793a7}
    .fixture > div,.fixture > article{margin:0;display:block;width:140px;max-width:none;padding:0}
    .fixture .bubble-wrap.mine{padding:0}
    .fixture .bubble{box-sizing:border-box;width:140px;height:70px;max-width:none}
    .fixture .bubble .media-grid{height:26px;background:#7893a9}
    .fixture .message-context-copy{position:static;transform:none}
    .fp-appearance215-sample{margin:12px 0;background:#8793a7}
    </style></head><body><main id="appRoot"><div class="fixture" id="scene"></div>
    <div class="fp-appearance215-sample"><div data-tail="preview-in">Привет!</div><div data-tail="preview-out">Как дела?</div></div></main></body></html>`}));
  await page.goto(origin+'/__tail2311');
  await page.evaluate(()=>{
    const scene=document.getElementById('scene');
    for(const [id,group,mine,extra,media] of [
      ['room-in',false,false,'',false],['room-out',false,true,'',false],
      ['group-in',true,false,'',true],['group-out',true,true,'',true],
      ['context-in',false,false,'message-context-copy',false],['context-out',true,true,'message-context-copy',false],
      ['grouped',true,false,'has-next-by-author',false],['gif',false,true,'fp2262-gif-message',true],
      ['sticker',false,false,'fp-expression221-message',true]
    ]){
      const {row,bubble}=FPChatPresentation230.messageShell({group,mine});
      if(extra)row.classList.add(extra);
      bubble.dataset.tail=id;
      bubble.append(FPChatPresentation230.textNode(media?'Переслано от Vi':'Сообщение',group));
      if(media){const tile=document.createElement('div');tile.className='media-grid';bubble.append(tile);}
      scene.append(row);
    }
  });
  const state=()=>page.locator('[data-tail]').evaluateAll(els=>els.map(el=>{
    const box=el.getBoundingClientRect(),cs=getComputedStyle(el),fill=getComputedStyle(el,'::before'),edge=getComputedStyle(el,'::after');
    return {id:el.dataset.tail,box:[box.x,box.y,box.width,box.height],bg:cs.backgroundColor,gradient:cs.backgroundImage,
      before:fill.content,after:edge.content,fill:fill.maskImage,edge:edge.maskImage,fillColor:fill.backgroundColor,fillGradient:fill.backgroundImage,
      edgeColor:edge.backgroundColor,left:edge.left,right:edge.right,maskSize:edge.maskSize,
      events:[fill.pointerEvents,edge.pointerEvents],z:[fill.zIndex,edge.zIndex]};
  }));
  let cases=0;
  for(const theme of ['dark','light']){
    await page.evaluate(theme=>FPAppearance215.applyTheme(theme),theme);
    for(const radius of [2,18,30]){
      await page.evaluate(radius=>FPAppearance215.set({radius,tail:0,wallpaper:'horizon'}),radius);
      const baseline=await state();
      for(const tail of [0,25,50,75,100]){
        await page.evaluate(tail=>FPAppearance215.set({tail}),tail);
        const actual=await state();
        for(const [i,s] of actual.entries()){
          assert.deepEqual(s.box,baseline[i].box,`layout shift: ${s.id}, ${radius}, ${tail}`);
          const off=!tail||['grouped','gif','sticker'].includes(s.id);
          if(off){assert.equal(s.before,'none');assert.equal(s.after,'none');continue;}
          const mine=s.id.endsWith('-out');
          assert.equal(s.before,'""');assert.equal(s.after,'""');
          assert.equal(s[mine?'right':'left'],(-7*tail/100)+'px');
          assert.deepEqual(s.events,['none','none']);assert.deepEqual(s.z,['-1','-1']);
          assert.match(s.fill,/^url\("data:image\/svg\+xml,/);assert.match(s.edge,/^url\("data:image\/svg\+xml,/);
          assert.notEqual(s.fill,s.edge);assert.equal(s.fillColor,s.bg);assert.equal(s.fillGradient,s.gradient);
          assert.equal(decodeURIComponent(s.fill).includes('scale(-1 1)'),mine);
          assert.equal(decodeURIComponent(s.edge).includes('scale(-1 1)'),mine);
          assert.equal(s.edgeColor,actual.find(v=>v.id===(mine?'preview-out':'preview-in')).edgeColor);
        }
        cases++;
      }
    }
    // Raster check at the actual 3x device scale. The tail adds pixels past
    // the bubble, and its bottom outline continues through the join.
    for(const radius of [2,18,30]){
      await page.evaluate(radius=>FPAppearance215.set({radius,tail:100}),radius);
      const current=await state(),shot=await page.screenshot({animations:'disabled'});
      const pixels=await page.evaluate(async({data,boxes})=>{
        const image=new Image();image.src='data:image/png;base64,'+data;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
        const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
        const dpr=devicePixelRatio;
        const pixel=(x,y)=>Array.from(ctx.getImageData(Math.floor(x*dpr),Math.floor(y*dpr),1,1).data).slice(0,3);
        return boxes.map(({id,box:[x,y,w,h]})=>{
          const mine=id.endsWith('-out'),start=mine?x+w:x,dir=mine?-1:1;
          const p=(dx,dy)=>pixel(start+dir*dx,y+h-dy);
          return {id,tail:p(-1.5,1.2),background:p(-9,1.2),interior:p(5,2.5),
            joinEdge:p(3,.5),baseEdge:p(27,.5),baseInside:p(27,2.5)};
        });
      },{data:shot.toString('base64'),boxes:current.filter(s=>/^(room|group|preview)-(in|out)$/.test(s.id))});
      const distance=(a,b)=>a.reduce((n,v,i)=>n+Math.abs(v-b[i]),0);
      for(const p of pixels){
        assert(distance(p.tail,p.interior)<distance(p.tail,p.background),`${theme} tail fill missing: ${JSON.stringify(p)}`);
        assert(distance(p.joinEdge,p.baseEdge)<=18,`${theme} outline breaks at join: ${JSON.stringify(p)}`);
        assert(distance(p.baseEdge,p.baseInside)>=5,`${theme} outline missing: ${JSON.stringify(p)}`);
      }
      console.log('PASS 231.1 '+theme+' theme, radius '+radius+': tail fill and continuous bottom edge at 3x ('+pixels.length+' bubbles)');
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS 231.1 '+cases+' theme/radius/slider combinations; shared renderer, context, preview, grouped and frameless exclusions; no geometry changes');
}).catch(e=>{console.error(e);process.exitCode=1;});
