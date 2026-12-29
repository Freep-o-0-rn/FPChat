(()=>{
  'use strict';
  if(window.FPStandaloneBack209)return;
  function install({root,allowed,back,version=()=>0}){
    if(!root||typeof back!=='function')return;
    let swipe=null,committing=false,timer=null;
    const mobile=()=>matchMedia('(max-width:900px)').matches;
    const prevent=e=>{if(e.cancelable)e.preventDefault();};
    const reset=()=>{swipe=null;root.style.transform='';root.style.opacity='';root.style.transition='';};
    document.addEventListener('touchstart',e=>{
      if(committing)return;
      if(swipe)reset();
      if(!root.isConnected||!mobile()||!allowed()||e.touches.length!==1||e.target.closest('input,textarea,select,[contenteditable],video,audio'))return;
      const t=e.touches[0];if(t.clientX>32)return;
      swipe={x:t.clientX,y:t.clientY,dx:0,axis:null};
      // The shared browser boundary also reserves edge history gestures.
      if(!e.target.closest('button,a,label'))prevent(e);
    },{capture:true,passive:false});
    document.addEventListener('touchmove',e=>{
      if(!swipe)return;
      if(e.touches.length!==1||!allowed()){reset();return;}
      const t=e.touches[0],dx=t.clientX-swipe.x,dy=t.clientY-swipe.y;
      if(!swipe.axis){
        if(Math.hypot(dx,dy)<10)return;
        swipe.axis=dx>0&&Math.abs(dx)>Math.abs(dy)?'back':'other';
      }
      if(swipe.axis!=='back')return;
      swipe.dx=Math.max(0,dx);prevent(e);
      root.style.transform='translate3d('+Math.min(swipe.dx,root.clientWidth*.88)+'px,0,0)';
      root.style.opacity=String(Math.max(.72,1-swipe.dx/Math.max(1,root.clientWidth)*.22));
    },{capture:true,passive:false});
    document.addEventListener('touchend',e=>{
      if(!swipe)return;
      const commit=swipe.axis==='back'&&swipe.dx>=70&&allowed();
      if(swipe.axis==='back')prevent(e);
      if(!commit){reset();return;}
      committing=true;swipe=null;const screen=version();
      root.style.transition='transform .14s ease,opacity .14s ease';
      root.style.transform='translate3d(105%,0,0)';root.style.opacity='.7';
      timer=setTimeout(()=>{committing=false;timer=null;reset();if(allowed()&&version()===screen)back();},matchMedia('(prefers-reduced-motion: reduce)').matches?0:135);
    },{capture:true,passive:false});
    document.addEventListener('touchcancel',reset,{capture:true,passive:true});
    window.addEventListener('pagehide',()=>{clearTimeout(timer);committing=false;reset();});
  }
  window.FPStandaloneBack209=Object.freeze({install});
})();
