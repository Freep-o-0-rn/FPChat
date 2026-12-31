/* Build 189.2: actual UI owner with minimal DOM and room-context fixture. */
'use strict';
async function exercise(source){
 let count=0;
 const check=(ok,msg)=>{if(!ok)throw Error(msg);count++;};
 class N {
  constructor(tag){this.tagName=tag;this.children=[];this.events={};this.attrs={};this.value='';this.textContent='';this.disabled=false;this.open=false;}
  get classList(){return {add:(...names)=>{this.className=[...new Set([...(this.className||'').split(/\s+/).filter(Boolean),...names])].join(' ');}};}
  append(...nodes){for(const n of nodes){n.remove();n.parent=this;this.children.push(n);}}
  insertBefore(n,b){n.remove();const i=this.children.indexOf(b);n.parent=this;this.children.splice(i<0?this.children.length:i,0,n);}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;}}
  replaceChildren(...nodes){for(const n of [...this.children])n.remove();this.append(...nodes);}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
  removeEventListener(k,fn){this.events[k]=(this.events[k]||[]).filter(f=>f!==fn);}
  fire(k){for(const fn of [...(this.events[k]||[])])fn({preventDefault(){},stopPropagation(){}});}
  click(){if(!this.disabled)this.fire('click');}
  showModal(){this.open=true;}
  close(){this.open=false;this.fire('close');}
  focus(){}
  get previousElementSibling(){return this.parent?.children[this.parent.children.indexOf(this)-1]||null;}
  get nextElementSibling(){return this.parent?.children[this.parent.children.indexOf(this)+1]||null;}
  querySelectorAll(s){const match=n=>s.split(',').some(k=>k.startsWith('.')?n.className===k.slice(1):n.tagName===k);return this.children.flatMap(n=>[...(match(n)?[n]:[]),...n.querySelectorAll(s)]);}
 }
 function makeContext(){const signal=new N('signal');signal.aborted=false;return {signal};}
 let ctx=makeContext(), claims=0,uuid=0,alerts=[],allowDiscard=true,sent=[];
 const body=new N('body'),document={body,createElement:t=>new N(t),querySelectorAll:s=>body.querySelectorAll(s)};
 const state={roomId:'a',roomNames:{a:'Чат A',b:'Чат B'}};
 const window={FPLayer173:{claim(){claims++;let active=true;return()=>{if(active){active=false;claims--;}};}},addEventListener(){}};
 const globals={window,document,state,STORAGE:{roomState:x=>x,get:x=>({deviceId:'dev-'+x,secret:'key'})},crypto:{randomUUID:()=>String(++uuid)},captureRoomView170:()=>({roomId:state.roomId,context:ctx}),isRoomViewCurrent170:v=>v.roomId===state.roomId&&v.context===ctx&&!v.context.signal.aborted,alert:m=>alerts.push(m),confirm:()=>allowDiscard,getRoomKey:async()=>({}),encryptText:async x=>({ciphertext:x,iv:'iv'}),processStableIncomingMessage:async()=>{},fetch:async (url,opts)=>{sent.push({url,...JSON.parse(opts.body)});return{ok:true,json:async()=>({ok:true,message:{id:7}})};}};
 function switchRoom(id){ctx.signal.aborted=true;ctx.signal.fire('abort');ctx=makeContext();state.roomId=id;}
 const run=new Function(...Object.keys(globals),'_switch','let chatViewReadyRoomId=state.roomId; function openChat(id){navigate(id);return Promise.resolve();} function navigate(id){_switch(id);chatViewReadyRoomId=id;} '+source+';return {navigate};');
 const nav=run(...Object.values(globals),switchRoom),api=window.FPChecklist189;
 const dialogs=()=>body.querySelectorAll('dialog'),dock=()=>body.querySelectorAll('.fp-checklist-dock189')[0];
 const btn=(root,t)=>root.querySelectorAll('button').find(b=>b.textContent===t);
 const aria=(root,t)=>root.querySelectorAll('input,select,button').find(n=>n.attrs['aria-label']===t);
 const items=root=>root.querySelectorAll('input').filter(n=>n.attrs['aria-label']==='Пункт списка');
 const tick=async()=>{for(let i=0;i<40;i++)await Promise.resolve();};
 // Draft lifecycle is independent of the attachment popup, which now
 // requires a real file input and position anchor (covered by browser tests).
 api.create('a');
 let d=dialogs()[0],name=aria(d,'Название списка');name.value='Покупки';name.fire('input');
 items(d)[0].value='Хлеб';items(d)[0].fire('input');btn(d,'+ Добавить пункт').click();
 items(d)[1].value='Молоко';items(d)[1].fire('input');btn(d,'+ Добавить пункт').click();
 const mode=aria(d,'Права доступа');mode.value='public';mode.fire('change');
 aria(d,'Свернуть создание списка').click();
 check(!dialogs().length&&claims===0,'minimize releases layer');check(!!dock(),'dock exists');
 nav.navigate('b');btn(dock(),'Развернуть').click();await tick();
 check(state.roomId==='a','original room restored');d=dialogs()[0];
 check(aria(d,'Название списка').value==='Покупки','title retained');
 check(items(d).map(n=>n.value).join('|')==='Хлеб|Молоко|','items retained');
 check(aria(d,'Права доступа').value==='public','mode retained');
 check(!dock()&&claims===1,'modal restored');
 d.fire('cancel');check(!!dock()&&claims===0,'Escape minimizes');
 btn(dock(),'Развернуть').click();await tick();
 allowDiscard=false;btn(dialogs()[0],'✕').click();check(dialogs().length===1,'cancel discard');
 nav.navigate('b');check(!!dock()&&claims===0,'context cancellation retains draft');
 btn(dock(),'Развернуть').click();await tick();btn(dialogs()[0],'Отправить').click();await tick();
 check(sent.length===1&&sent[0].url.includes('/a/checklists'),'send targets original chat');
 check(sent[0].mode==='public'&&sent[0].items.length===2,'send retains content');
 check(!dock()&&!dialogs().length&&claims===0,'confirmed send clears draft');
 check(alerts.length===0,'no unexpected alerts');
 return count;
}
module.exports={exercise};
if(typeof require!=='undefined'&&require.main===module){
 const fs=require('node:fs'),path=require('node:path');
 exercise(fs.readFileSync(path.join(__dirname,'../public/checklist189.js'),'utf8')).then(n=>console.log('PASS '+n+' checklist draft checks')).catch(e=>{console.error(e);process.exitCode=1;});
}
