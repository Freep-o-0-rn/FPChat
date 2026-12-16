'use strict';
// Browser tests use the same pinned MapLibre implementation as the application.
// A deterministic minimal local style replaces only the third-party tile service;
// there is no fake map/marker SDK and no production change. FPCHAT_TEST_LIVE_MAP=1
// keeps the actual CDN/style requests for a separate network smoke test.
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
async function prepareLocationMap194(page){
 const html=fs.readFileSync(path.join(__dirname,'../public/location-map194.html'),'utf8');
 const version=require('maplibre-gl/package.json').version;
 assert(html.includes(`maplibre-gl@${version}/dist/maplibre-gl.js`),'test and production MapLibre versions differ');
 page.on('requestfailed',r=>{if(/unpkg\.com|tiles\.openfreemap\.org/.test(r.url()))console.error('MAP requested asset failed:',r.url(),r.failure()?.errorText);});
 if(process.env.FPCHAT_TEST_LIVE_MAP==='1')return;
 const sdkPath=path.dirname(require.resolve('maplibre-gl'));
 await page.route(`https://unpkg.com/maplibre-gl@${version}/dist/maplibre-gl.js`,route=>route.fulfill({path:path.join(sdkPath,'maplibre-gl.js'),contentType:'application/javascript',headers:{'access-control-allow-origin':'*'}}));
 await page.route(`https://unpkg.com/maplibre-gl@${version}/dist/maplibre-gl.css`,route=>route.fulfill({path:path.join(sdkPath,'maplibre-gl.css'),contentType:'text/css',headers:{'access-control-allow-origin':'*'}}));
 for(const [name,background] of [['liberty','#e6eee7'],['dark','#17222b']]){
  await page.route('https://tiles.openfreemap.org/styles/'+name,route=>route.fulfill({json:{version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':background}}]},headers:{'access-control-allow-origin':'*'}}));
 }
}
module.exports={prepareLocationMap194};
