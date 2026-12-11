'use strict';
const {create,compare,choose}=require('../public/scroll-state190.js');
async function exercise(api={create,compare,choose}){
 let passed=0;const check=(v,m)=>{if(!v)throw Error(m);passed++;};
 let time=1000000,seq=0;const timers=new Map(),disk=new Map(),requests=[],remote=new Map();
 class E {
  constructor(){this.events={};}
  addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
  removeEventListener(k,fn){this.events[k]=(this.events[k]||[]).filter(f=>f!==fn);}
  fire(k,e={}){for(const fn of [...(this.events[k]||[])])fn({target:this,pointerType:'mouse',touches:[],...e});}
 }
 const root=new E();let room='A',box=null,worker=null,resize=null,mutation=null;
 const storage={getItem:k=>disk.get(k)||null,setItem:(k,v)=>disk.set(k,v)};
 class RO{constructor(cb){resize=cb;}observe(){}unobserve(){}disconnect(){}}
 class MO{constructor(cb){mutation=cb;}observe(){}disconnect(){}}
 function makeBox(start=1,count=1000){
  const b=new E();b.top=0;b.clientHeight=600;b.contains=()=>false;b.getBoundingClientRect=()=>({top:0,bottom:b.clientHeight});
  b.children=Array.from({length:count},(_,i)=>{const n={dataset:{messageId:String(start+i)},height:40+i%5*13};n.getBoundingClientRect=()=>{const index=b.children.indexOf(n),top=b.children.slice(0,index).reduce((s,x)=>s+x.height,0)-b.top;return{top,bottom:top+n.height};};return n;});
  Object.defineProperty(b,'scrollHeight',{get:()=>b.children.reduce((s,n)=>s+n.height,0)});
  Object.defineProperty(b,'scrollTop',{get:()=>b.top,set:v=>{b.top=Math.max(0,Math.min(b.scrollHeight-b.clientHeight,v));}});
  return b;
 }
 const bottom=b=>b.scrollHeight-b.clientHeight-b.scrollTop<=1;
 const owner={isOpening:()=>false,write(b,v,behavior,reason){b.scrollTop=v;worker.afterWrite(b,behavior,reason);return true;}};
 const deps={storage,request:(r,d,p)=>new Promise(resolve=>requests.push({r,d,p,resolve})),now:()=>time,delay:(fn,ms)=>{const id=++seq;timers.set(id,{fn,at:time+ms});return id;},cancel:id=>timers.delete(id),writer:'writer-A',eventRoot:root,documentBody:{},ResizeObserver:RO,MutationObserver:MO,rows:b=>b.children,isCurrent:(b,r)=>box===b&&room===r,isBottom:bottom,hasNewer:()=>false};
 worker=api.create(owner,deps);
 const advance=ms=>{const end=time+ms;for(let guard=0;guard<1000;guard++){const due=[...timers].filter(([id,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;timers.delete(due[0]);time=due[1].at;due[1].fn();}time=end;};
 const tick=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
 const get=r=>JSON.parse(storage.getItem('fpchat:scroll190:'+r+':D')||'null');
 const input=(v)=>{box.fire('wheel');box.scrollTop=v;box.fire('scroll');};
 const deliver=async req=>{const previous=remote.get(req.r);if(!previous||api.compare(req.p,previous)>0)remote.set(req.r,req.p);req.resolve({ok:true,json:async()=>({viewState:remote.get(req.r)})});await tick();};
 box=makeBox();box.scrollTop=box.scrollHeight;worker.attach(box,room,'D');
 check(worker.mode()==='FOLLOW_BOTTOM','initial tail');
 box.children.at(-1).height+=300;resize();check(bottom(box),'late checklist growth pins bottom');
 check(get('A')===null,'automatic layout does not persist');
 input(10000);advance(180);const p1=get('A');check(p1&&!p1.atBottom,'manual scrolling saves anchor');
 const anchor=box.children.find(n=>Number(n.dataset.messageId)===p1.anchorMessageId),offset=anchor.getBoundingClientRect().top;
 box.children[0].height+=220;resize();check(Math.abs(anchor.getBoundingClientRect().top-offset)<=1,'preserve visible anchor after resize above viewport');
 check(get('A').positionVersion===p1.positionVersion,'resize does not change revision');
 box.children[0].height-=100;resize();check(Math.abs(anchor.getBoundingClientRect().top-offset)<=1,'shrink anchor compensation');
 advance(400);const old=requests.at(-1);check(old.p.positionVersion===p1.positionVersion,'debounced network write');
 input(box.scrollHeight);advance(580);const fresh=requests.at(-1);check(fresh!==old&&fresh.p.atBottom,'newer tail snapshot');
 await deliver(fresh);await deliver(old);check(remote.get('A').atBottom,'reordered requests retain newer tail');
 input(5000);worker.flush(true);const beforeSwitch=get('A');check(!beforeSwitch.atBottom,'flush before room transition');
 worker.detach();room='B';box=makeBox(1001,100);worker.attach(box,room,'D');advance(1000);check(get('B')===null,'outgoing timer cannot save incoming room');
 worker.detach();room='A';box=makeBox();check(worker.select('A','D',p1).positionVersion===beforeSwitch.positionVersion,'local unsynced snapshot wins');
 worker.attach(box,room,'D');box.fire('touchstart',{touches:[{}]});box.scrollTop=1234;box.fire('scroll');advance(400);check(get('A').positionVersion===beforeSwitch.positionVersion,'finger-held scroll not committed');
 box.fire('touchend',{touches:[]});box.scrollTop=2350;box.fire('scroll');advance(180);check(get('A').positionVersion>beforeSwitch.positionVersion,'inertia final position persisted');
 const saved=get('A');box.fire('touchstart',{touches:[{}]});box.fire('touchend',{touches:[]});advance(180);check(get('A').positionVersion===saved.positionVersion,'tap does not persist');
 const ticket=worker.navigate(box);input(4500);check(worker.ticket()!==ticket,'manual input invalidates navigation');worker.finishNavigation(box,ticket);advance(180);check(!get('A').atBottom,'late navigation ignored');
 const prior=get('A');const a=box.children.find(n=>Number(n.dataset.messageId)===prior.anchorMessageId);const next=box.children[box.children.indexOf(a)+1],nextOffset=next.getBoundingClientRect().top;box.children.splice(box.children.indexOf(a),1);mutation();check(Math.abs(next.getBoundingClientRect().top-nextOffset)<=1,'deleted anchor uses next surviving row');
 const t=worker.navigate(box);owner.write(box,box.scrollHeight,'auto');worker.finishNavigation(box,t);advance(180);check(get('A').atBottom,'explicit navigation commits tail');
 box.clientHeight=350;resize();check(bottom(box),'viewport resize holds tail');
 input(4200);const jumpTicket=worker.navigate(box);check(!get('A').atBottom,'starting navigation commits preceding user action');owner.write(box,box.scrollHeight,'auto');worker.finishNavigation(box,jumpTicket);check(get('A').atBottom,'completed navigation persists before a fast room switch');
 owner.write(box,10000,'auto');check(worker.mode()==='READ_HISTORY','programmatic movement updates live mode');
 const programAnchor=worker.debug().anchors[0],programNode=box.children.find(n=>Number(n.dataset.messageId)===programAnchor.id);
 box.children[0].height+=120;resize();check(Math.abs(programNode.getBoundingClientRect().top-programAnchor.offset)<=1,'programmatic reader is not pulled to tail');
 input(5000);const activeAnchor=worker.debug().anchors[0],activeNode=box.children.find(n=>Number(n.dataset.messageId)===activeAnchor.id);
 box.children[0].height+=300;resize();check(Math.abs(activeNode.getBoundingClientRect().top-activeAnchor.offset-300)<=1,'active scroll does not interrupt native momentum');
 advance(180);check(Math.abs(activeNode.getBoundingClientRect().top-activeAnchor.offset)<=1,'deferred resize is compensated at settle');check(get('A').anchorMessageId===activeAnchor.id,'settle saves original user anchor');
 check(api.compare({positionVersion:2,positionWriter:'a'},{positionVersion:1,positionWriter:'z'})>0,'version ordering');
 check(api.compare({positionVersion:2,positionWriter:'b'},{positionVersion:2,positionWriter:'a'})>0,'same revision tie-break');
 worker.detach();return passed;
}
module.exports={exercise};
if(require.main===module)exercise().then(n=>console.log('PASS '+n+' scroll-state checks')).catch(e=>{console.error(e);process.exitCode=1;});
