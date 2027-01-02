/* Build 225: shared expression preview contract. Build 228 adds encrypted
   attachment indices and a caption for animated WebP. No internal identifiers
   leave the formatter for a reserved expression, even if truncated. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.FPMessagePreview225=api;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
  'use strict';
  const prefix='[FPChat221:';
  const fallback='Новое сообщение';
  function validProviderSlug(id){return typeof id==='string'&&id.length>0&&id.length<=180&&id===id.trim()&&!/[,\s\x00-\x1f\x7f]/u.test(id);}
  function parse(value){
    if(typeof value!=='string'||!value.startsWith(prefix)||value.length>100000||!value.endsWith(']'))return null;
    try{
      const p=JSON.parse(value.slice(prefix.length,-1));
      if(!['sticker','gif','klipy'].includes(p.kind)||(p.kind==='klipy'?!validProviderSlug(p.id):typeof p.id!=='string'||p.id.length>180||!/^[a-zA-Z0-9_-]*$/.test(p.id))||typeof p.pack!=='string'||!(/^[a-zA-Z0-9_-]*$/.test(p.pack)))return null;
      const extension=Object.hasOwn(p,'indices228')||Object.hasOwn(p,'caption228');
      if(extension){
        const ids=p.indices228;
        if(p.kind!=='gif'||p.id!==''||p.pack!==''||typeof p.caption228!=='string'||!Array.isArray(ids)||!ids.length||ids.length>10||new Set(ids).size!==ids.length||ids.some(i=>!Number.isInteger(i)||i<0||i>9))return null;
      }else if(value.length>512)return null;
      return p;
    }catch{return null;}
  }
  function encodeAnimations228(caption,indices){
    const value=prefix+JSON.stringify({kind:'gif',id:'',pack:'',indices228:indices,caption228:String(caption||'')})+']';
    return parse(value)?value:null;
  }
  function displayCaption228(value){const p=parse(value);return p?.indices228?p.caption228:value;}
  function kind(value){
    if(typeof value!=='string')return null;
    const parsed=parse(value.trim());
    if(parsed)return parsed.kind==='sticker'?'sticker':'gif';
    // Also reject a marker embedded in an old sender-prefixed or truncated
    // preview, rather than displaying the partially serialized payload.
    return value.includes(prefix)?'invalid':null;
  }
  function summary(value){
    const type=kind(value);
    const caption=parse(value)?.caption228;if(type==='gif'&&caption&&!caption.includes(prefix))return caption;
    return type==='sticker'?'Стикер':type==='gif'?'GIF':type==='invalid'?fallback:value==='[cannot decrypt]'?'Сообщение недоступно':value;
  }
  function notification(value){
    const type=kind(value);
    if(type==='sticker')return 'Отправил стикер';
    if(type==='gif'){const caption=parse(value)?.caption228;return caption&&!caption.includes(prefix)?caption:'Отправил гифку';}
    if(type==='invalid'||typeof value!=='string'||!value.trim()||value==='[cannot decrypt]')return fallback;
    return value;
  }
  function isNativeGIF(item){
    return item?.media_kind==='image'&&/^image\/gif(?:;|$)/i.test(item.mime_type||'');
  }
  function isGIFMedia(item,value){
    const p=parse(typeof value==='string'?value.trim():value);
    if(!item)return false;
    if(item.__fpGif226||isNativeGIF(item))return true;
    if(p?.kind!=='gif')return false;
    if(p.indices228)return (item.media_kind==='image'&&/^image\/webp(?:;|$)/i.test(item.mime_type||'')||item.media_kind==='video'&&item.mime_type==='video/mp4')&&p.indices228.includes(Number(item.file_order));
    return (item.media_kind==='image'&&/^image\/(gif|webp)(?:;|$)/i.test(item.mime_type||''))||
      (item.media_kind==='video'&&/^video\/mp4(?:;|$)/i.test(item.mime_type||''));
  }
  function isViewerMedia(item,value){
    return Boolean(item?.public_id&&['image','video'].includes(item.media_kind)&&!isGIFMedia(item,value)&&parse(typeof value==='string'?value.trim():value)?.kind!=='sticker');
  }
  function isImageGIF(media){
    return Array.isArray(media)&&media.length===1&&isNativeGIF(media[0]);
  }
  function groupSummary(row){
    const value=summary(row?.plain?.text);
    const caption=typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
    if(row?.kind==='checklist')return ('Список'+(caption?': '+caption:'')).slice(0,140);
    if(row?.kind==='location')return row.structured?.type==='live_location'?'Трансляция геопозиции':'Геопозиция';
    if(caption)return caption.slice(0,140);
    const types=(row?.plain?.files||[]).map(f=>String(f.type||''));
    const photo=types.length&&types.every(t=>t.startsWith('image/')),video=types.length&&types.every(t=>t.startsWith('video/')),gif=types.length===1&&/^image\/gif(?:;|$)/i.test(types[0]);
    return ({mixed:'Вложения',text:'Сообщение',photo_video:gif?'GIF':photo?'Фото':video?'Видео':'Фото / видео',files:'Файл',voice:'Голосовое сообщение',gif_sticker:'GIF / стикер',location:'Геопозиция',checklist:'Список'})[row?.kind]||'Сообщение';
  }
  function messageSummary(value,message){
    return message?.type==='media'&&isImageGIF(message.media)&&!String(value||'').trim()?'GIF':summary(value);
  }
  function messageNotification(value,message){
    return message?.type==='media'&&isImageGIF(message.media)&&!String(value||'').trim()?'Отправил гифку':notification(value);
  }
  function pushPreview(value){
    if(typeof value!=='string'||!value.trim())return '';
    return notification(value).slice(0,80);
  }
  return Object.freeze({prefix,parse,encodeAnimations228,displayCaption228,validProviderSlug,kind,summary,notification,isNativeGIF,isGIFMedia,isViewerMedia,isImageGIF,groupSummary,messageSummary,messageNotification,pushPreview});
});
