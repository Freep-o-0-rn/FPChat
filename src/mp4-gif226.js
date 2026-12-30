'use strict';

// Bounded ISO BMFF metadata validation for local GIFs stored as H.264 MP4.
// This is not a decoder; do not trust a client-supplied MIME or dimensions.
// Accept ordinary non-fragmented MP4, not arbitrary ISO BMFF formats.
const MAX_BYTES=8*1024*1024, MAX_DURATION=30, MAX_PIXELS=1920*1080, MAX_FRAMES=1800;
function mp4Info(b){
  if(!Buffer.isBuffer(b)||b.length<32||b.length>MAX_BYTES)return null;
  let budget=4096;
  function boxes(start,end){
    const out=[];
    for(let p=start;p<end;){
      if(--budget<0||end-p<8)throw Error('box');
      let size=b.readUInt32BE(p),header=8;
      const type=b.toString('ascii',p+4,p+8);
      if(size===1){if(end-p<16)throw Error('size');const big=b.readBigUInt64BE(p+8);if(big>BigInt(end-p))throw Error('size');size=Number(big);header=16;}
      if(size===0)size=end-p;
      if(size<header||size>end-p)throw Error('size');
      out.push({type,start:p+header,end:p+size});p+=size;
    }
    return out;
  }
  const exactly=(list,type)=>{const match=list.filter(x=>x.type===type);if(match.length!==1)throw Error(type);return match[0];};
  const inner=x=>boxes(x.start,x.end);
  const need=(x,n)=>{if(x.end-x.start<n)throw Error(x.type);};
  function timing(x){
    need(x,20);
    const version=b[x.start];if(version!==0&&version!==1)throw Error('version');
    if(version===1)need(x,32);
    const at=x.start+(version===1?20:12),scale=b.readUInt32BE(at);
    const ticks=version===1?Number(b.readBigUInt64BE(at+4)):b.readUInt32BE(at+4);
    if(!scale||!Number.isSafeInteger(ticks)||ticks<=0||ticks/scale>MAX_DURATION+.001)throw Error('duration');
    return {scale,duration:ticks/scale};
  }
  try{
    const top=boxes(0,b.length),ftyp=exactly(top,'ftyp'),moov=exactly(top,'moov'),mdat=top.filter(x=>x.type==='mdat'&&x.end>x.start);
    need(ftyp,8);
    if(top[0]!==ftyp||!mdat.length||top.some(x=>!['ftyp','moov','mdat','free','skip','wide'].includes(x.type)))return null;
    // MP4-compatible brand (major or compatible); do not accept MOV/HEIC.
    if(ftyp.end-ftyp.start>256||(ftyp.end-ftyp.start)%4)return null;
    const brands=[b.toString('ascii',ftyp.start,ftyp.start+4)];
    for(let p=ftyp.start+8;p<ftyp.end;p+=4)brands.push(b.toString('ascii',p,p+4));
    if(!brands.some(x=>/^(isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(x)))return null;
    const movie=inner(moov);timing(exactly(movie,'mvhd'));
    if(movie.some(x=>x.type==='mvex'))return null;
    const tracks=movie.filter(x=>x.type==='trak');if(tracks.length<1||tracks.length>2)return null;
    let result=null,audio=false;
    for(const t of tracks){
      const track=inner(t),mdia=inner(exactly(track,'mdia'));
      const hd=exactly(mdia,'hdlr');need(hd,12);
      const handler=b.toString('ascii',hd.start+8,hd.start+12);
      const time=timing(exactly(mdia,'mdhd'));
      const stbl=inner(exactly(inner(exactly(mdia,'minf')),'stbl'));
      const stsd=exactly(stbl,'stsd');need(stsd,8);
      if(b.readUInt32BE(stsd.start+4)!==1)return null;
      const list=boxes(stsd.start+8,stsd.end);if(list.length!==1)return null;
      const sample=list[0];
      if(handler==='soun'){
        if(audio||sample.type!=='mp4a')return null;audio=true;continue;
      }
      if(handler!=='vide'||result||!['avc1','avc3'].includes(sample.type))return null;
      need(sample,78);
      const width=b.readUInt16BE(sample.start+24),height=b.readUInt16BE(sample.start+26);
      if(!width||!height||width>1920||height>1920||width*height>MAX_PIXELS)return null;
      const config=exactly(boxes(sample.start+78,sample.end),'avcC');need(config,7);if(b[config.start]!==1)return null;
      const stts=exactly(stbl,'stts');need(stts,8);const n=b.readUInt32BE(stts.start+4);
      if(!n||n>MAX_FRAMES||stts.end-stts.start!==8+n*8)return null;
      let frames=0,ticks=0;
      for(let p=stts.start+8;p<stts.end;p+=8){const count=b.readUInt32BE(p),delta=b.readUInt32BE(p+4);if(!count||!delta)return null;frames+=count;ticks+=count*delta;if(frames>MAX_FRAMES||!Number.isSafeInteger(ticks))return null;}
      if(frames<2||ticks/time.scale>MAX_DURATION+.001||frames/(ticks/time.scale)>60.1)return null;
      const stsz=exactly(stbl,'stsz');need(stsz,12);
      const fixed=b.readUInt32BE(stsz.start+4),count=b.readUInt32BE(stsz.start+8);
      if(count!==frames||stsz.end-stsz.start!==(fixed?12:12+4*count))return null;
      let bytes=0;for(let i=0;i<count;i++){const size=fixed||b.readUInt32BE(stsz.start+12+4*i);if(!size||size>MAX_BYTES)return null;bytes+=size;}
      if(bytes>mdat.reduce((sum,x)=>sum+x.end-x.start,0))return null;
      // Validate video sample/chunk mapping and in-file ranges.
      const co=stbl.filter(x=>x.type==='stco'||x.type==='co64');if(co.length!==1)return null;
      const offsets=co[0],stride=offsets.type==='co64'?8:4;need(offsets,8);
      const chunks=b.readUInt32BE(offsets.start+4);
      if(!chunks||chunks>frames||offsets.end-offsets.start!==8+chunks*stride)return null;
      const sc=exactly(stbl,'stsc');need(sc,8);const scn=b.readUInt32BE(sc.start+4);
      if(!scn||scn>chunks||sc.end-sc.start!==8+scn*12)return null;
      const map=[];for(let p=sc.start+8;p<sc.end;p+=12){const first=b.readUInt32BE(p),per=b.readUInt32BE(p+4),desc=b.readUInt32BE(p+8);if(!first||first>chunks||!per||per>frames||desc!==1||(map.length&&first<=map.at(-1).first))return null;map.push({first,per});}
      if(map[0].first!==1)return null;
      let idx=0,mi=0;const ranges=[];
      for(let i=1;i<=chunks;i++){
        if(mi+1<map.length&&map[mi+1].first===i)mi++;
        const per=map[mi].per;if(idx+per>count)return null;
        let len=0;for(let k=0;k<per;k++,idx++)len+=fixed||b.readUInt32BE(stsz.start+12+4*idx);
        const p=offsets.start+8+(i-1)*stride,off=stride===8?Number(b.readBigUInt64BE(p)):b.readUInt32BE(p);
        if(!Number.isSafeInteger(off)||!mdat.some(x=>off>=x.start&&off+len<=x.end))return null;
        ranges.push([off,off+len]);
      }
      if(idx!==count)return null;
      ranges.sort((a,c)=>a[0]-c[0]);if(ranges.some((r,i)=>i&&r[0]<ranges[i-1][1]))return null;
      result={mime:'video/mp4',width,height,animated:true,duration:time.duration};
    }
    return result&&{...result,audio};
  }catch{return null;}
}
module.exports={mp4Info};
