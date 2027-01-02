/* 211: document presentation and explicit original-file download.
   Encryption, upload, preview and room lifecycle remain with the existing owners. */
(()=>{
'use strict';
const paths={
 photo:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/>',
 file:'<path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10zM13 3v7h7M8 14h8m-8 3h6"/>',
 location:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2.5"/>',
 list:'<path d="M11 6h10M11 12h10M11 18h10M3 6l2 2 3-4M3 12l2 2 3-4M3 18l2 2 3-4"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3"/>'
};
const markup=kind=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(paths[kind]||paths.file)+'</svg>';
function icon(kind){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
 svg.innerHTML=paths[kind]||paths.file;return svg;
}
function size(value){
 const n=Number(value)||0;
 if(n<1024)return n+' Б';
 const ratio=n<1048576?n/1024:n/1048576;
 return Number(ratio.toFixed(1)).toLocaleString('ru-RU')+(n<1048576?' КБ':' МБ');
}
function cleanName(value,fallback='Файл'){
 // Never interpret an authenticated filename as markup, a path, a URL or a
 // bidi override. The content bytes are returned completely unchanged.
 const name=String(value||'').replace(/[\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'_').trim();
 return !name||name==='.'||name==='..'?fallback:Array.from(name).slice(0,255).join('');
}
function label(name,bytes){
 const ext=name.includes('.')?name.split('.').pop():'';
 if(bytes==null)return ext&&ext.length<=10?ext.toUpperCase():'Файл';
 return size(bytes)+(ext&&ext.length<=10?' · '+ext.toUpperCase():'');
}
async function filename(item,key){
 try{if(item.original_name_iv&&item.original_name_ciphertext)return cleanName(await decryptText(item.original_name_iv,item.original_name_ciphertext,key));}catch{}
 return 'FPChat-'+String(item.public_id||'file').replace(/[^a-z0-9_-]/gi,'');
}
function previewMarkup(file){
 const name=cleanName(file.name);
 return '<span class="fp-file211-icon">'+markup('file')+'</span><span class="fp-file211-copy"><strong>'+safeText(name)+'</strong><small>'+safeText(label(name,file.size))+'</small></span>';
}
function cardMarkup(item,index){
 return '<button type="button" class="fp-file211-card" data-file-index="'+Number(index)+'" aria-label="Скачать файл"><span class="fp-file211-icon">'+markup('file')+'</span><span class="fp-file211-copy"><strong>Файл</strong><small>'+safeText(size(item.size_bytes))+'</small></span><span class="fp-file211-download">'+markup('download')+'</span></button>';
}
// Common original-byte download and mobile share path. The file card
// deliberately uses download only, whereas a photo/video may use native Share.
function downloadBlob(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=cleanName(name);
 a.style.display='none';document.body.append(a);
 try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
async function saveMedia(blob,name){
 const file=new File([blob],cleanName(name),{type:blob.type||'application/octet-stream'});
 if(window.matchMedia('(max-width:900px)').matches&&navigator.share&&navigator.canShare?.({files:[file]})){
   try{await navigator.share({files:[file]});return true;}catch(error){if(error?.name==='AbortError')return false;}
 }
 downloadBlob(blob,name);return true;
}
let activeDownload=null;
function mount(row,media,view,message){
 const active=()=>row.isConnected&&(view.group230?view.group230.current():isRoomViewCurrent170(view))&&!view.context?.signal?.aborted&&!row.dataset.fpEvicted174;
 for(const card of row.querySelectorAll('.fp-file211-card')){
   const item=media[Number(card.dataset.fileIndex)];if(!item||item.media_kind!=='file')continue;
   const title=card.querySelector('strong'),detail=card.querySelector('small'),resolved=view.group230?Promise.resolve(cleanName(item.name)):filename(item,view.key);
   resolved.then(name=>{if(active()){title.textContent=name;detail.textContent=label(name,item.size_bytes);card.setAttribute('aria-label','Скачать '+name);}});
   card.addEventListener('click',async e=>{
     e.stopPropagation();e.preventDefault();
     if(!active()||card.disabled)return;
     if(activeDownload){detail.textContent='Дождитесь завершения загрузки';return;}
     const ticket={};activeDownload=ticket;card.disabled=true;detail.textContent='Загрузка…';
     let name;
     try{
       name=await resolved;
       if(!active())return;
       let blob;
       if(view.group230)blob=await item.resolve(view.context.signal);
       else {
         const deviceId=STORAGE.get(STORAGE.roomState(view.roomId))?.deviceId;
         if(!deviceId)return;
         blob=await readEncryptedMedia174('/api/media/'+encodeURIComponent(item.public_id)+'/blob?deviceId='+encodeURIComponent(deviceId),'application/octet-stream',view.key,{signal:view.context?.signal,cache:'no-store',fpConsumer186:'file-download',fpParent186:window.FPRuntime169?.loading?.roomToken(view.context)?.id});
       }
       if(!active())return;
       if((!view.group230||item.size_bytes!=null)&&blob.size!==Number(item.size_bytes))throw Error('file size mismatch');
       downloadBlob(blob,name);
       detail.textContent=label(name,blob.size);
       if(!view.group230&&row.dataset.incoming==='1'&&row.dataset.read!=='1')markMessageRead(message.id);
     }catch{if(active())detail.textContent='Не удалось скачать. Повторить';}
     finally{if(activeDownload===ticket)activeDownload=null;if(active())card.disabled=false;}
   });
 }
}
window.FPFiles211=Object.freeze({icon,filename,size,previewMarkup,cardMarkup,mount,downloadBlob,saveMedia});
})();
