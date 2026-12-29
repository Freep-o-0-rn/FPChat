'use strict';
const assert=require('node:assert/strict'),{run}=require('./browser-harness174.cjs');
run(async({newClient,errors})=>{
  const page=await newClient(p=>p.setViewportSize({width:390,height:844}));
  const main=page.locator('.fp-settings131[data-page=main]');
  const privacy=page.locator('.fp-settings131[data-page=privacy]');
  const nav=await page.evaluate(()=>performance.timeOrigin);
  const style=async root=>root.locator('.fp-settings131-icon:not(.p-face206)').evaluateAll(icons=>icons.map(icon=>{
    const tile=getComputedStyle(icon),svg=getComputedStyle(icon.querySelector('svg'));
    return {page:icon.closest('[data-open]').dataset.open,bg:tile.backgroundColor,geometry:[tile.width,tile.height,tile.borderRadius,svg.width,svg.height,svg.strokeWidth,svg.strokeLinecap,svg.strokeLinejoin,svg.fill,svg.stroke]};
  }));
  for(const theme of ['light','dark']){
    await page.evaluate(theme=>{applyTheme(theme);setView('settings');},theme);
    await main.waitFor();
    const reference=(await style(main)).find(i=>i.page==='privacy');
    assert(reference);
    await main.locator('[data-open=privacy]').click();
    const items=await style(privacy);
    assert.deepEqual(items.map(i=>i.page),['privacy-discovery217','privacy-presence217','privacy-photo217','messages215','blacklist']);
    assert.deepEqual(items.map(i=>i.bg),['rgb(50, 135, 217)','rgb(37, 137, 87)','rgb(142, 92, 246)','rgb(20, 127, 178)','rgb(230, 92, 92)']);
    for(const item of items)assert.deepEqual(item.geometry,reference.geometry,`${theme}: ${item.page} uses settings icon style`);
    assert.equal(reference.geometry.at(-1),'rgb(255, 255, 255)');
    for(const item of items){
      await privacy.locator(`[data-open="${item.page}"]`).click();
      await page.locator(`.fp-settings131[data-page="${item.page}"]`).waitFor();
      await page.locator('.fp-settings131-back').click();
      await privacy.waitFor();
    }
    await page.locator('.fp-settings131-back').click();
    await main.waitFor();
    console.log(`PASS 219.1 ${theme}: all 5 icon tiles match Settings geometry, strokes, palette; all five submenus and Back work`);
  }
  assert.equal(await page.evaluate(()=>performance.timeOrigin),nav);
  assert.deepEqual(errors,[]);
}).catch(err=>{console.error(err);process.exitCode=1;});
