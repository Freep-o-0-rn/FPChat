/* Canvas editor for user-owned files. Original animated bytes are preserved.
   Uniform-background removal is local colour segmentation, not an AI service. */
(() => {
'use strict';
const MAX=8*1024*1024;
const fileBlob=(canvas,mime='image/png')=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('IMAGE_EXPORT')),mime));
const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
function size(w,h,max=768){const ratio=Math.min(1,max/Math.max(w,h));return [Math.max(1,Math.round(w*ratio)),Math.max(1,Math.round(h*ratio))];}
async function decode(file){
  const url=URL.createObjectURL(file);const image=new Image();
  try{image.src=url;await image.decode();if(image.naturalWidth*image.naturalHeight>4096*4096)throw Error('IMAGE_TOO_LARGE');const [w,h]=size(image.naturalWidth,image.naturalHeight);const c=canvas(w,h);c.getContext('2d').drawImage(image,0,0,w,h);return c;}
  finally{URL.revokeObjectURL(url);}
}
function removeBackground(c,tolerance=68){
  const ctx=c.getContext('2d',{willReadFrequently:true}),{width:w,height:h}=c,im=ctx.getImageData(0,0,w,h),p=im.data,seen=new Uint8Array(w*h),queue=new Int32Array(w*h);let end=0,start=0;
  const corners=[0,w-1,(h-1)*w,w*h-1].map(i=>[p[4*i],p[4*i+1],p[4*i+2]]);
  function visit(i){if(seen[i])return;seen[i]=1;const n=i*4;if(p[n+3]===0||corners.some(rgb=>Math.hypot(p[n]-rgb[0],p[n+1]-rgb[1],p[n+2]-rgb[2])<=tolerance)){p[n+3]=0;queue[end++]=i;}}
  for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x);}for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1);}
  while(start<end){const i=queue[start++],x=i%w;if(x)visit(i-1);if(x<w-1)visit(i+1);if(i>=w)visit(i-w);if(i+w<w*h)visit(i+w);}
  ctx.putImageData(im,0,0);return c;
}
function smooth(c,amount){if(amount<=0)return;const ctx=c.getContext('2d'),{width:w,height:h}=c,im=ctx.getImageData(0,0,w,h),p=im.data,copy=new Uint8ClampedArray(p),radius=Math.min(4,Math.max(1,Math.round(amount/25)));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const idx=(y*w+x)*4;if(!copy[idx+3])continue;let sum=0,n=0;for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<w&&yy<h){sum+=copy[(yy*w+xx)*4+3];n++;}}p[idx+3]=Math.round(copy[idx+3]*(1-amount/100)+sum/n*(amount/100));}ctx.putImageData(im,0,0);
}
function rotate(c){const n=canvas(c.height,c.width),ctx=n.getContext('2d');ctx.translate(n.width/2,n.height/2);ctx.rotate(Math.PI/2);ctx.drawImage(c,-c.width/2,-c.height/2);return n;}
function crop(c,left,top,right,bottom){const x=Math.floor(c.width*left/100),y=Math.floor(c.height*top/100),w=Math.floor(c.width*(100-left-right)/100),h=Math.floor(c.height*(100-top-bottom)/100);if(w<1||h<1)throw Error('INVALID_CROP');const n=canvas(w,h);n.getContext('2d').drawImage(c,x,y,w,h,0,0,w,h);return n;}
// Small deterministic GIF89a encoder with fixed 3-3-2 palette and regular
// CLEAR codes. Every frame is full-sized, preserving timing and aspect ratio.
function encodeGIF(frames,w,h,delay=10){
  const chunks=[];const b=(...v)=>chunks.push(Uint8Array.from(v));const ascii=s=>chunks.push(new TextEncoder().encode(s));const word=n=>[n&255,n>>8&255];
  ascii('GIF89a');b(...word(w),...word(h),0xf7,0,0);
  for(let i=0;i<256;i++)b(Math.round((i>>5)*255/7),Math.round((i>>2&7)*255/7),Math.round((i&3)*255/3));
  b(0x21,0xff,11);ascii('NETSCAPE2.0');b(3,1,0,0,0);
  for(const frame of frames){
    b(0x21,0xf9,4,0,...word(delay),0,0,0x2c,0,0,0,0,...word(w),...word(h),0,8);
    const raw=[];let bits=0,num=0;const code=v=>{bits|=v<<num;num+=9;while(num>=8){raw.push(bits&255);bits>>>=8;num-=8;}};
    // Clear every 200 literals: dictionary never reaches the 10-bit boundary.
    for(let i=0;i<w*h;i++){if(i%200===0)code(256);const j=i*4;code((frame[j]&224)|(frame[j+1]>>3&28)|(frame[j+2]>>6));}code(257);if(num)raw.push(bits&255);
    for(let k=0;k<raw.length;k+=255){const part=raw.slice(k,k+255);b(part.length,...part);}b(0);
  }
  b(0x3b);return new Blob(chunks,{type:'image/gif'});
}
async function clip(file,start=0,duration=3,onProgress=()=>{}){
  if(file.size>100*1024*1024)throw Error('VIDEO_TOO_LARGE');
  const u=URL.createObjectURL(file),v=document.createElement('video');v.preload='auto';v.muted=true;v.playsInline=true;
  const wait=(event)=>new Promise((resolve,reject)=>{const clean=()=>{clearTimeout(t);v.removeEventListener(event,ok);v.removeEventListener('error',bad);},ok=()=>{clean();resolve();},bad=()=>{clean();reject(Error('VIDEO_DECODE'));},t=setTimeout(bad,10000);v.addEventListener(event,ok,{once:true});v.addEventListener('error',bad,{once:true});});
  try{const loaded=wait('loadeddata');v.src=u;await loaded;const [w,h]=size(v.videoWidth,v.videoHeight,256);const c=canvas(w,h),ctx=c.getContext('2d',{willReadFrequently:true}),frames=[];start=Math.min(Math.max(0,start),Math.max(0,v.duration-.1));duration=Math.min(4,Math.max(.2,duration),v.duration-start);const count=Math.min(40,Math.max(2,Math.floor(duration*10)));
    for(let i=0;i<count;i++){const at=Math.min(v.duration-.02,start+i/10);if(Math.abs(v.currentTime-at)>.015){const seeked=wait('seeked');v.currentTime=at;await seeked;}ctx.drawImage(v,0,0,w,h);frames.push(ctx.getImageData(0,0,w,h).data);onProgress(i+1,count);}
    const blob=encodeGIF(frames,w,h);if(blob.size>MAX)throw Error('GIF_TOO_LARGE');return blob;
  }finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(u);}
}
window.FPStickerEditor221={decode,removeBackground,smooth,rotate,crop,fileBlob,clip,encodeGIF};
})();
