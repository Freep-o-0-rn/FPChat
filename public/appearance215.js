/* Build 215: one presentation preference owner, no navigation or network I/O.
 * CSS tokens change immediately; persistent wallpaper is a bounded local image.
 */
(()=>{
  'use strict';
  if(window.FPAppearance215)return;
  const root=document.documentElement,system=matchMedia('(prefers-color-scheme: dark)');
  const THEME='fpchat:theme',KEY='fpchat:appearance215',CUSTOM='fpchat:wallpaper215';
  const themes=new Set(['auto','light','dark']),papers=new Set(['default','gradient','geometry','horizon','custom']);
  const defaults=Object.freeze({font:16,radius:18,tail:0,wallpaper:'default'});
  const read=k=>{try{return localStorage.getItem(k);}catch{return null;}};
  const clamp=(v,min,max,fallback)=>Number.isFinite(Number(v))?Math.round(Math.min(max,Math.max(min,Number(v)))):fallback;
  let rawPicture=null,cachedPicture='',appliedPicture=null;
  const picture=()=>{const x=read(CUSTOM)||'';if(x!==rawPicture){rawPicture=x;cachedPicture=x.length<=760000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(x)?x:'';}return cachedPicture;};
  function prefs(){
    let p;try{p=JSON.parse(read(KEY)||'null');}catch{}
    const wallpaper=papers.has(p?.wallpaper)?p.wallpaper:defaults.wallpaper;
    return {font:clamp(p?.font,12,24,16),radius:clamp(p?.radius,2,30,18),tail:clamp(p?.tail,0,100,defaults.tail),wallpaper:wallpaper==='custom'&&!picture()?'default':wallpaper,alwaysRead:p?.alwaysRead===true};
  }
  // Only UI preferences persist; reaction messages and mutation queues remain RAM-only.
  const quickReactionOwner=()=>read('fpchat:device-id')||'guest';
  const quickReactionKey=()=> 'fpchat:quick-reactions188:'+quickReactionOwner();
  function quickReactionIds(){try{return JSON.parse(read(quickReactionKey()));}catch{return null;}}
  function setQuickReactionIds(ids){if(ids===null)localStorage.removeItem(quickReactionKey());else localStorage.setItem(quickReactionKey(),JSON.stringify(ids));}
  function theme(){const v=read(THEME);return themes.has(v)?v:'auto';}
  // The corner patch has the same silhouette for the bubble and its
  // one-pixel inner outline. Generate it once per slider change, not per
  // message; no DOM measurements, network resources or layout changes.
  let tailShapeKey='';
  function applyTailShape(p){
    const key=p.radius+':'+p.tail;if(tailShapeKey===key)return;tailShapeKey=key;
    const set=(name,value)=>root.style.setProperty('--fp-tail-'+name+'215',value);
    const progress=p.tail/100,t=7*progress,r=Math.max(2,p.radius-8);
    if(!progress){for(const name of ['fill-start','fill-end','edge-start','edge-end'])set(name,'none');return;}
    const h=Math.max(r,2*t),w=t+r+2;
    const morph=1-Math.pow(1-progress,3),mix=(a,b)=>a+(b-a)*morph;
    const n=v=>String(Math.round(v*1000)/1000),k=.55228475;
    const round=Math.min(.65,t*.12)*morph;
    // Interpolate from the ordinary quarter circle to a short, curved
    // tail. The leading tangent follows the side; the base follows the
    // bottom edge. A tiny rounded tip avoids a needle-shaped projection.
    const sy=mix(h-r,0),eX=mix(t+r,.65),eY=h-round;
    const contour='M '+n(t)+' 0 V '+n(sy)+' C '+n(t)+' '+n(mix(h-r+k*r,h*.64))+' '+n(mix(t+(1-k)*r,t*.7))+' '+n(mix(h,h-.9))+' '+n(eX)+' '+n(eY)+' Q '+n(Math.max(0,eX-round))+' '+n(h)+' '+n(eX+round)+' '+n(h)+' H '+n(w);
    const shape=contour+' V 0 Z';
    function mask(edge,mirror){
      const draw=edge?'<defs><clipPath id="tail"><path d="'+shape+'"/></clipPath></defs><path d="'+contour+'" fill="none" stroke="white" stroke-width="2" stroke-linejoin="round" clip-path="url(#tail)"/>':'<path fill="white" d="'+shape+'"/>';
      const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+n(w)+' '+n(h)+'" preserveAspectRatio="none">'+(mirror?'<g transform="translate('+n(w)+' 0) scale(-1 1)">'+draw+'</g>':draw)+'</svg>';
      return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
    }
    set('width',n(w)+'px');set('height',n(h)+'px');
    // CSS rescales adjacent corner radii on short bubbles. Keep the patch
    // below the top corner even at the largest rounding setting.
    set('safe-height',n(100*r/(r+p.radius-2))+'%');
    set('fill-start',mask(false,false));set('fill-end',mask(false,true));
    set('edge-start',mask(true,false));set('edge-end',mask(true,true));
  }
  function refresh(){
    const requested=theme(),dark=requested==='dark'||requested==='auto'&&system.matches;
    const previous=root.dataset.theme;
    root.dataset.theme=dark?'dark':'light';
    root.classList.toggle('dark',dark&&!!document.querySelector('body.fp-account-glass202'));
    root.style.colorScheme=dark?'dark':'light';
    root.style.setProperty('--fp-surface215',dark?'#162337':'#f6f9fd');
    root.style.backgroundColor=dark?'#162337':'#f6f9fd';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#162337':'#f6f9fd');
    const p=prefs();root.style.setProperty('--fp-font215',p.font+'px');root.style.setProperty('--fp-radius215',p.radius+'px');root.style.setProperty('--g202-radius',p.radius+'px');
    // Seven pixels at full size fits both the group avatar gutter and chat padding.
    root.style.setProperty('--fp-tail215',(p.tail*7/100)+'px');
    root.dataset.fpTail215=p.tail?'on':'off';
    applyTailShape(p);
    root.dataset.fpWallpaper215=p.wallpaper;
    const img=picture();if(img!==appliedPicture){appliedPicture=img;if(img)root.style.setProperty('--fp-wallpaper-custom215','url("'+img+'")');else root.style.removeProperty('--fp-wallpaper-custom215');}
    if(previous!==root.dataset.theme)window.dispatchEvent(new Event('fpchat:theme215'));
    window.dispatchEvent(new Event('fpchat:appearance215'));
  }
  function applyTheme(value){if(!themes.has(value))return false;localStorage.setItem(THEME,value);refresh();return true;}
  function set(change){
    const next={...prefs(),...change};
    next.alwaysRead=next.alwaysRead===true;next.font=clamp(next.font,12,24,16);next.radius=clamp(next.radius,2,30,18);next.tail=clamp(next.tail,0,100,defaults.tail);
    if(!papers.has(next.wallpaper)||next.wallpaper==='custom'&&!picture())next.wallpaper='default';
    localStorage.setItem(KEY,JSON.stringify(next));refresh();return next;
  }
  // Upload is only a local display wallpaper. Decode/re-encode, bound pixels
  // and storage; no raw file, EXIF, SVG, remote URLs or server uploads.
  let imageGeneration=0;
  async function custom(file){
    if(!file||!/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/.test(file.type)||file.size>20*1024*1024)throw Error('Выберите изображение до 20 МБ.');
    const generation=++imageGeneration,profile=read('fpchat:device-id')+'|'+read('fpchat:account200'),url=URL.createObjectURL(file);
    try{
      const image=new Image();image.src=url;await image.decode();
      if(!image.naturalWidth||!image.naturalHeight)throw Error('Изображение не удалось открыть.');
      let scale=Math.min(1,2048/Math.max(image.naturalWidth,image.naturalHeight)),data='';
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
      for(let step=0;step<5;step++){
        canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
        ctx.fillStyle='#edf3fa';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
        for(const quality of [.9,.82,.72,.62]){data=canvas.toDataURL('image/jpeg',quality);if(data.length<=760000)break;}
        if(data.length<=760000)break;scale*=.72;
      }
      if(data.length>760000||!data.startsWith('data:image/jpeg;base64,/9j/'))throw Error('Не удалось подготовить обои.');
      if(generation!==imageGeneration||profile!==read('fpchat:device-id')+'|'+read('fpchat:account200'))throw Error('Профиль изменился.');
      const old=read(CUSTOM);
      try{localStorage.setItem(CUSTOM,data);set({wallpaper:'custom'});}
      catch(e){if(old)localStorage.setItem(CUSTOM,old);else localStorage.removeItem(CUSTOM);throw Error('Недостаточно места для обоев.');}
      return true;
    }finally{URL.revokeObjectURL(url);}
  }
  function selectWallpaper(id){++imageGeneration;return set({wallpaper:id});}
  function deleteWallpaper(){++imageGeneration;set({wallpaper:'default'});localStorage.removeItem(CUSTOM);refresh();}
  system.addEventListener?.('change',()=>{if(theme()==='auto')refresh();});
  if(!system.addEventListener)system.addListener?.(()=>{if(theme()==='auto')refresh();});
  window.addEventListener('pageshow',refresh);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  window.addEventListener('storage',event=>{if([THEME,KEY,CUSTOM,'fpchat:device-id','fpchat:account200',null].includes(event.key)){++imageGeneration;refresh();}});
  window.addEventListener('fpchat:account-change',refresh);
  window.FPAppearance215=Object.freeze({quickReactionOwner,quickReactionIds,setQuickReactionIds,theme,prefs,applyTheme,refresh,set,custom,selectWallpaper,deleteWallpaper,hasCustom:()=>!!picture()});
  refresh();
})();
