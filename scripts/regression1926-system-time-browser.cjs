'use strict';
const assert=require('node:assert/strict');
const {run}=require('./browser-harness174.cjs');
run(async({newClient,errors})=>{
 const events=[
  {id:3,type:'notice',createdAt:'2026-12-14T00:52:00',readAt:'2026-12-14T01:00:00',payload:{}},
  {id:2,type:'notice',createdAt:'2026-12-13T00:52:00',readAt:'2026-12-14T01:00:00',payload:{}},
  {id:1,type:'notice',createdAt:'invalid',readAt:'2026-12-14T01:00:00',payload:{}}
 ];
 const page=await newClient(async page=>{
  await page.clock.setFixedTime(new Date(2026,11,14,23,59));
  await page.route('**/api/system/state?*',route=>route.fulfill({json:{ok:true,hasEvents:true,total:3,unread:0,latestAt:events[0].createdAt}}));
  await page.route('**/api/system/events?*',route=>route.fulfill({json:{ok:true,events}}));
  await page.route('**/api/chat-requests/mine?*',route=>route.fulfill({json:{ok:true,requests:[]}}));
 });
 await page.waitForFunction(()=>window.FPSystem144?.setEventTime&&window.__fpChatRequestSystem147Installed);
 // Test local-calendar and UTC server parsing with an actual client-local date.
 const formatting=await page.evaluate(()=>{
  const el=document.createElement('span'),stamp=value=>{FPSystem144.setEventTime(el,value);return el.textContent;};
  const iso=new Date(2026,11,14,0,52).toISOString();
  const sql=iso.slice(0,19).replace('T',' ');
  return [stamp(iso),stamp(sql),stamp('2025-12-14T00:52:00'),stamp(null),stamp('invalid')];
 });
 assert.deepEqual(formatting,['Сегодня в 0:52','Сегодня в 0:52','14.12.2025 0:52','','']);
 await page.evaluate(()=>FPSystem144.open());
 const times=page.locator('.fp-system145-overlay .fp-system145-event-time');
 await page.waitForFunction(()=>document.querySelectorAll('.fp-system145-overlay .fp-system145-event-time').length===3);
 assert.deepEqual(await times.allTextContents(),['','13.12.2026 0:52','Сегодня в 0:52']);
 await page.evaluate(()=>FPSystem144.close());
 // The visible row is intercepted by the enhanced request-system renderer.
 await page.locator('.fp-system145-row').click();
 await page.waitForFunction(()=>document.querySelectorAll('.fp-system145-overlay .fp-system145-event-time').length===3);
 assert.deepEqual((await times.allTextContents()).sort(),['','13.12.2026 0:52','Сегодня в 0:52'].sort());
 await page.clock.setFixedTime(new Date(2026,11,15,0,1));
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await page.waitForFunction(()=>[...document.querySelectorAll('.fp-system145-overlay .fp-system145-event-time')].some(el=>el.textContent==='14.12.2026 0:52'));
 assert.equal((await times.allTextContents()).some(t=>t.startsWith('Сегодня')),false);
 assert.deepEqual(errors,[]);
 console.log('PASS 192.6 both system renderers, UTC parsing, invalid dates and local midnight rollover');
}).catch(error=>{console.error(error);process.exitCode=1;});
