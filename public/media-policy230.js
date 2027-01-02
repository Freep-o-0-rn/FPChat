/* Shared attachment limits across chat types. Group MIME stays encrypted;
 * the server enforces the category's largest permitted ciphertext size. */
((root,factory)=>{
 const policy=factory();
 if(typeof module==='object'&&module.exports)module.exports=policy;
 else root.FPMediaPolicy230=policy;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
 'use strict';
 const MiB=1024*1024, limits=Object.freeze({image:10*MiB,video:100*MiB,file:100*MiB,audio:25*MiB-28});
 const maxBytes=(kind,mime='')=>limits[kind]??(kind==='voice'?limits.audio:kind==='files'?limits.file:(kind==='photo_video'||kind==='gif_sticker')&&/^image\//i.test(mime)?limits.image:limits.video);
 const groupMaxBytes=kind=>kind==='voice'?limits.audio:kind==='files'?limits.file:limits.video;
 const packedBytes=plain=>17+Math.ceil((plain+16)*4/3);
 return Object.freeze({limits,maxBytes,groupMaxBytes,packedBytes,maxFiles:10,maxTotalSize:1024*MiB,chunkBytes:8*MiB,legacyBytes:8*MiB,thumbnailBytes:512*1024,groupStorageBytes:512*MiB});
});
