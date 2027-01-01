'use strict';
// Exercise the production presentation helpers, without a browser/layout claim.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(require('node:path').join(__dirname,'..','public',f),'utf8');
class Node{
  constructor(tag){this.tagName=tag;this.className='';this.children=[];this.attrs=new Map();this.isConnected=true;this.disabled=false;const classes=new Set();this.classList={add:n=>classes.add(n),remove:n=>classes.delete(n),contains:n=>classes.has(n),toggle:(n,on)=>on?classes.add(n):classes.delete(n)};}
  append(n){this.children.push(n);n.parent=this;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
  querySelector(q){return this.children.find(n=>'.'+n.className===q)||null;}
  setAttribute(n,v){this.attrs.set(n,v);}
  removeAttribute(n){this.attrs.delete(n);}
}
const window={},document={createElement:tag=>new Node(tag)};
vm.runInNewContext(read('chat-presentation230.js'),{window,document,console});
const P=window.FPChatPresentation230;
for(const group of [false,true]){
 for(const mine of [false,true]){
  const {row,bubble}=P.messageShell({group,mine});
  assert(row.className.includes('fp-chat-message230'));
  assert.equal(row.className.split(' ').includes('msg'),!group,'no legacy room owner on group nodes');
  assert.equal(row.className.split(' ').includes('mine'),mine);
  assert.equal(row.children[0],bubble);assert(bubble.className.split(' ').includes('bubble'));
 }
 const header=P.headerMarkup({group,title:'<script>evil</script>',privateRoom:true});
 for(const action of ['back','refresh','menu'])assert(header.includes('data-fp-chat-action="'+action+'"'));
 assert.equal((header.match(/<svg /g)||[]).length,3);
 assert(header.includes('fp-header222-glass'));assert(header.includes('fp-chat-identity230'));
 assert(header.includes('&lt;script&gt;evil&lt;/script&gt;'));assert(!header.includes('<script>'));
 assert(header.includes(group?'id="groupReload230"':'id="reloadBtn"'));
 assert.equal(header.includes('class="lock206"'),!group);
 const quote=P.replyMarkup({id:'" onclick="evil',author:'<a>',preview:'&',group});
 assert(quote.includes(group?'data-reply-message230=':'data-reply-message-id='));
 assert(!quote.includes('onclick="evil'));assert(quote.includes('&lt;a&gt;'));assert(quote.includes('&amp;'));
 assert(P.textMarkup('<img>',group).includes('&lt;img&gt;'));
 assert.equal(P.textNode('<img>',group).textContent,'<img>');
}
const back=new Node('button');P.badge(back,120);assert.equal(back.children[0].textContent,'99+');P.badge(back,5);assert.equal(back.children.length,1);assert.equal(back.children[0].textContent,'5');P.badge(back,0);assert.equal(back.children.length,0);
for(const value of ['↩','⧉','⇩','✎','⌫','⌖','📌','✓'])assert(P.menuIcon(value).startsWith('<svg'));
for(const status of ['sent','delivered','read','sending'])assert(P.receipt(status).includes('data-fp-receipt230="'+status+'"'));
const app=read('app.js'),group=read('groups230.js'),css=read('appearance215.css');
assert(app.includes('FPChatPresentation230.headerMarkup')&&group.includes('FPChatPresentation230.headerMarkup'));
assert(app.includes('P.messageShell({mine})')&&group.includes('P.messageShell({group:true,mine:row.mine})'));
assert(app.includes('FPChatPresentation230.withRefresh')&&group.includes('FPChatPresentation230.withRefresh'));
assert(css.includes('.has-next-by-author')&&css.includes('.fp-expression221-message,.fp2262-gif-message')&&css.includes('.media-tile,.fp-file211-card'));
assert(css.includes('prefers-reduced-motion:reduce')&&css.includes('safe-area-inset-bottom'));
assert(read('index.html').includes('/chat-presentation230.js?v='));
(async()=>{
 const button=new Node('button');let complete,started=0,live=true;
 const job=P.withRefresh(button,()=>live,()=>{started++;return new Promise(r=>complete=r);});
 assert(button.disabled&&button.classList.contains('fp-refresh206'));assert.equal(button.attrs.get('aria-busy'),'true');
 await P.withRefresh(button,()=>live,()=>{started++;return true;});assert.equal(started,1);
 complete(true);assert.equal(await job,true);assert.equal(button.disabled,false);assert.equal(button.attrs.has('aria-busy'),false);
 assert.equal(await P.withRefresh(button,()=>live,()=>false),false);assert(button.classList.contains('fp-refresh-error206'));
 assert.equal(await P.withRefresh(button,()=>live,()=>true),true);assert(!button.classList.contains('fp-refresh-error206'));
 const old=new Node('button');let finish;const stale=P.withRefresh(old,()=>live,()=>new Promise(r=>finish=r));live=false;old.isConnected=false;finish(true);await stale;assert(old.disabled,'do not write stale UI');
 console.log('PASS 230.0.13 shared header/action/receipt/badge, escaped text and quotes, transport-specific DOM hooks, shared refresh and stale-view guard, preference/animation/safe-area source contract');
})().catch(e=>{console.error(e);process.exitCode=1;});
