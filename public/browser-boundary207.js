/* A browser-default boundary, not a feature gesture recognizer.
 * Never stops propagation; chat/drawer/viewer/map owners still get events. */
(() => {
  if(window.FPBrowserBoundary207)return;
  const EDGE=32,AXIS=10;
  const EDIT='input,textarea,select,[contenteditable]:not([contenteditable="false"])';
  const NON_TEXT_INPUTS=new Set(['button','submit','reset','checkbox','radio','range','file','image','color','hidden']);
  function editor(node){
    const candidate=node?.closest(EDIT);
    if(!candidate||NON_TEXT_INPUTS.has(candidate.type))return null;
    if(candidate.tagName==='INPUT'||candidate.tagName==='TEXTAREA'||candidate.tagName==='SELECT')return candidate;
    const nearest=node.closest('[contenteditable]');
    return nearest?.getAttribute('contenteditable')==='false'?null:candidate;
  }
  const NATIVE_CONTROL='button,a,[role=button],label,.chat-row,[role=tab]';
  const OWNED='.media-viewer-overlay,.maplibregl-map,.fp-loc-map194,.fp-voice-waveform,.fp-voice-preview-waveform,.fp-voice-live-waveform,.fp-checklist-handle192,video,audio';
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
    const editable=editor(node);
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
  // Every screen and portalled overlay shares a single native-menu boundary.
  // Explicit application DnD (sticker packs) and actual editors retain native
  // behavior. Never stop propagation: custom context/gesture owners still run.
  for(const type of ['contextmenu','dragstart','selectstart']){
    document.addEventListener(type,e=>{
      const node=element(e.target);
      if(!node||editor(node))return;
      if(type==='dragstart'&&node.closest('[draggable="true"]'))return;
      prevent(e);
    },{capture:true});
  }
  window.FPBrowserBoundary207=Object.freeze({edge:EDGE});
})();
