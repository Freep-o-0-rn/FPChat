/* Build 225: shared, presentation-only expression preview contract.
   The marker and encrypted message remain unchanged. No identifiers leave
   the formatter for a reserved expression, even if it is truncated. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.FPMessagePreview225=api;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
  'use strict';
  const prefix='[FPChat221:';
  const fallback='Новое сообщение';
  function parse(value){
    if(typeof value!=='string'||!value.startsWith(prefix)||value.length>512||!value.endsWith(']'))return null;
    try{
      const p=JSON.parse(value.slice(prefix.length,-1));
      if(!['sticker','gif','klipy'].includes(p.kind)||typeof p.id!=='string'||p.id.length>180||!/^[a-zA-Z0-9_-]*$/.test(p.id)||typeof p.pack!=='string'||!(/^[a-zA-Z0-9_-]*$/.test(p.pack)))return null;
      return p;
    }catch{return null;}
  }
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
    return type==='sticker'?'Стикер':type==='gif'?'GIF':type==='invalid'?fallback:value==='[cannot decrypt]'?'Сообщение недоступно':value;
  }
  function notification(value){
    const type=kind(value);
    if(type==='sticker')return 'Отправил стикер';
    if(type==='gif')return 'Отправил гифку';
    if(type==='invalid'||typeof value!=='string'||!value.trim()||value==='[cannot decrypt]')return fallback;
    return value;
  }
  function isNativeGIF(item){
    return item?.media_kind==='image'&&/^image\/gif(?:;|$)/i.test(item.mime_type||'');
  }
  function isGIFMedia(item,value){
    return Boolean(item&&(item.__fpGif226||isNativeGIF(item)||(
      parse(typeof value==='string'?value.trim():value)?.kind==='gif'&&
      ((item.media_kind==='image'&&/^image\/(gif|webp)(?:;|$)/i.test(item.mime_type||''))||
       (item.media_kind==='video'&&/^video\/mp4(?:;|$)/i.test(item.mime_type||'')))
    )));
  }
  function isImageGIF(media){
    return Array.isArray(media)&&media.length===1&&isNativeGIF(media[0]);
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
  return Object.freeze({prefix,parse,kind,summary,notification,isNativeGIF,isGIFMedia,isImageGIF,messageSummary,messageNotification,pushPreview});
});
