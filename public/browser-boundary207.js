/* A browser-default boundary, not a feature gesture recognizer.
 * Never stops propagation; chat/drawer/viewer/map owners still get events. */
(() => {
  if(window.FPBrowserBoundary207)return;
  const EDGE=32,AXIS=10;
  const EDIT='input,textarea,select,[contenteditable]:not([contenteditable="false"])';
  const NATIVE_CONTROL='button,a,[role=button],label,.chat-row,[role=tab]';
  const OWNED='.media-viewer-overlay,.maplibregl-map,.fp-loc-map194,.fp-voice-waveform,.fp-voice-preview-waveform,.fp-voice-live-waveform,.fp-checklist-handle192,video,audio';
  const NO_NATIVE_IMAGE='.p-face206 img,.fp-profile142-avatar img,.fp-username-search143-avatar img,.fp-media191-content img,.fp-gallery134 img';
  const GROUP_SURFACE='.fp-g230-overlay,.fp-g230-list-row,.fp-g230-top,.fp-g230-search-button,#fp-g230-global-results,.fp-g230-create-chooser';
  const GROUP_PORTAL='dialog,.message-context-root,#mediaViewerRoot,.fp-forward214-overlay,.fp221-modal,.fp-profile144-overlay,.fp-reaction-details188-overlay';
  const NO_NATIVE_CONTROL='#sidebar button,#fpBottomNav201 button,.chat-header button,.fp-media191-head button,.fp-media191-tabs button';
  let start=null;
  const element=target=>target instanceof Element?target:target?.parentElement;
  const mobile=()=>matchMedia('(max-width:900px)').matches;
  const prevent=e=>{if(e.cancelable)e.preventDefault();};
  function scrollAncestors(node){
    const nodes=[];
    for(let p=node;p&&p!==document.documentElement;p=p.parentElement){
      if(p===document.body)continue;
      const style=getComputedStyle(p);
      if(/^(auto|scroll|overlay)$/.test(style.overflowY)&&p.scrollHeight>p.clientHeight+1)nodes.push(p);
    }
    const root=document.scrollingElement;
    if(root&&!nodes.includes(root))nodes.push(root);
    return nodes;
  }
  document.addEventListener('touchstart',e=>{
    start=null;
    if(!mobile()||e.touches?.length!==1)return;
    const node=element(e.target),t=e.touches[0];
    if(!node||node.closest(OWNED))return;
    const editable=node.closest(EDIT);
    // A focused editor owns text selection/caret movements. For an unfocused
    // editor we still guard horizontal edge motion, but never its tap.
    if(editable&&editable.contains(document.activeElement))return;
    const width=document.documentElement.clientWidth||innerWidth;
    const edge=t.clientX<=EDGE||t.clientX>=width-EDGE;
    start={x:t.clientX,y:t.clientY,edge,axis:null,nodes:null,node,editable:!!editable};
    // Do not suppress a normal tap or text input just because it is near an edge.
    if(edge&&!editable&&!node.closest(NATIVE_CONTROL))prevent(e);
  },{capture:true,passive:false});
  document.addEventListener('touchmove',e=>{
    if(!start||e.touches?.length!==1){start=null;return;}
    const t=e.touches[0],dx=t.clientX-start.x,dy=t.clientY-start.y;
    if(!start.axis){
      if(Math.hypot(dx,dy)<AXIS)return;
      start.axis=Math.abs(dx)>Math.abs(dy)?'x':'y';
    }
    if(start.axis==='x'){
      // Reserve both browser history edges, without stealing the feature action.
      if(start.edge)prevent(e);
      return;
    }
    if(dy<=0||start.editable)return;
    // Fallback for browser pull-to-refresh at the top of nested scrollers.
    // A real scroll that can still travel towards its start must stay native.
    if(!start.nodes)start.nodes=scrollAncestors(start.node);
    if(start.nodes.every(node=>node.scrollTop<=1))prevent(e);
  },{capture:true,passive:false});
  const reset=()=>{start=null;};
  document.addEventListener('touchend',reset,{capture:true,passive:true});
  document.addEventListener('touchcancel',reset,{capture:true,passive:true});
  window.addEventListener('pagehide',reset);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
  for(const type of ['contextmenu','dragstart']){
    document.addEventListener(type,e=>{
      const node=element(e.target);
      if(!node||node.closest(EDIT))return;
      const group=node.closest(GROUP_SURFACE)||document.querySelector('.fp-g230-overlay')&&node.closest(GROUP_PORTAL);
      if(group||node.closest(NO_NATIVE_IMAGE+','+NO_NATIVE_CONTROL))prevent(e);
    },{capture:true});
  }
  window.FPBrowserBoundary207=Object.freeze({edge:EDGE});
})();
