const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const listeners={},windowEvents={},obs=[],frames=new Map();let seq=0,visibility=false;
const ctx={setTransform(){},clearRect(){},fillRect(){},imageSmoothingEnabled:true};
class Node{
 constructor(id=''){this.id=id;this.children=[];this.hidden=false;this.dataset={};this.style={setProperty(){},removeProperty(){}};this.classList={toggle(){}};this.value='auto';this.textContent='';}
 append(n){if(n.parent)n.parent.children=n.parent.children.filter(x=>x!==n);this.children.push(n);n.parent=this;}
 setAttribute(){} getContext(){return ctx;} closest(s){return s==='#arcade-developer-control'&&this===select?control:null;}
}
const hero=new Node(),attract=new Node('arcade-attract'),control=new Node('arcade-developer-control'),select=new Node('seasonal-preview-select'),status=new Node('seasonal-preview-status'),body=new Node(),html=new Node();attract.hidden=true;control.append(select);
const nodes={ 'arcade-attract':attract,'arcade-developer-control':control,'seasonal-preview-select':select,'seasonal-preview-status':status };
const document={body,documentElement:html,readyState:'complete',hidden:false,querySelector:()=>hero,createElement:()=>new Node(),getElementById:id=>nodes[id]||null,addEventListener:(k,fn)=>listeners[k]=fn};
const motion={matches:false,addEventListener:(k,fn)=>motion.change=fn};let interval;
class FakeDate extends Date{constructor(...a){super(...(a.length?a:['2026-12-23T16:00:00Z']));}static now(){return Date.parse('2026-12-23T16:00:00Z');}}
const window={document,matchMedia:()=>motion,innerWidth:390,innerHeight:844,devicePixelRatio:1,requestAnimationFrame:fn=>{frames.set(++seq,fn);return seq},cancelAnimationFrame:id=>frames.delete(id),addEventListener:(k,fn)=>windowEvents[k]=fn,setInterval:fn=>interval=fn};
class MutationObserver{constructor(fn){this.fn=fn;}observe(n){obs.push({n,fn:this.fn});}}
vm.runInNewContext(fs.readFileSync(__dirname+'/../seasonal-effects.js','utf8'),{window,Intl,Date:FakeDate,MutationObserver,console,Math});
assert.equal(html.dataset.seasonalTheme,'christmas');const canvas=body.children[0];assert.equal(canvas.hidden,false);assert.equal(hero.children.length,1);assert.equal(frames.size,1);
const choose=v=>{select.value=v;listeners.change({target:select});};
choose('halloween');assert.equal(html.dataset.seasonalTheme,'halloween');assert.equal(frames.size,1);
attract.hidden=false;obs.find(x=>x.n===attract).fn();assert.equal(canvas.parent,attract);
attract.hidden=true;obs.find(x=>x.n===attract).fn();assert.equal(canvas.parent,body);
motion.matches=true;motion.change();assert.equal(canvas.hidden,true);assert.equal(frames.size,0);
motion.matches=false;motion.change();assert.equal(canvas.hidden,false);
document.hidden=true;listeners.visibilitychange();assert.equal(frames.size,0);
document.hidden=false;listeners.visibilitychange();assert.equal(frames.size,1);
choose('off');assert.equal(html.dataset.seasonalTheme,'');assert.equal(hero.children[0].hidden,true);assert.equal(frames.size,0);
choose('auto');assert.equal(html.dataset.seasonalTheme,'christmas');
choose('halloween');delete nodes['seasonal-preview-select'];interval();assert.equal(html.dataset.seasonalTheme,'christmas');
console.log('Mock DOM: preview, clearing, losing operator mount, Attract reparent, hidden tab and reduced motion passed.');
