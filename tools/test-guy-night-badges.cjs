const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const client=fs.readFileSync(__dirname+'/../script.js','utf8'),operator=fs.readFileSync(__dirname+'/../player-pass-integration.js','utf8');
const read=client.slice(client.indexOf('// Guy Night reputation badges'),client.indexOf('// Player stat cards:'));
class Elem{
 constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.attrs={};this.style={};this.listeners={};this.isConnected=true;this.hidden=false;this.disabled=false;this._value='';this.textContent='';}
 append(...children){this.children.push(...children);if(this.tag==='select'&&!this._value)this._value=children[0]?.value||'';}
 replaceChildren(...children){this.children=children;if(this.tag==='select')this._value=children[0]?.value||'';}
 setAttribute(k,v){this.attrs[k]=v;} addEventListener(k,f){this.listeners[k]=f;}
 get value(){return this._value;} set value(v){this._value=v;} get options(){return this.children;} get childElementCount(){return this.children.length;}
}
const playerGroup=new Elem();playerGroup.dataset.leaderBadgePlayer='DON';
const root={querySelectorAll:()=>[playerGroup]}, visible={hidden:false};
const window={arcadePerformanceBadgeMeta:{},addEventListener(){},dispatchEvent(e){this.event=e.type;},prompt:()=> 'fixture',confirm:()=>true};
const document={createElement:tag=>new Elem(tag),hidden:false,addEventListener(){}};
let feed=[{player:'DON',badge:'hero',active:true,issued_at:'2026-12-23T12:00:00Z'},{player:'DON',badge:'scumbag',active:false},{player:'DON',badge:'unexpected',active:true}];
const context=vm.createContext({window,document,leadersAll:root,leadersDialog:visible,clearTimeout(){},setTimeout(){},setInterval(){},fetch:async(url)=>({ok:true,json:async()=>url.endsWith('arcade_guy_night_badges')?feed:[]}),console});
const leader=client.slice(client.indexOf('// Overall Leaders: read'),client.indexOf('function openLeaders()'));
(async()=>{
 vm.runInContext(read+leader,context);
 const rows=await vm.runInContext('readGuyNightBadges()',context);assert.equal(rows.length,1);assert.equal(rows[0].badge,'hero');
 await vm.runInContext('refreshLeaderboardBadges()',context);assert.equal(playerGroup.children.length,1);assert.equal(playerGroup.children[0].textContent,'🦸');
 feed=[{player:'DON',badge:'scumbag',active:true,issued_at:'2026-12-23T12:00:00Z'}];
 await vm.runInContext('refreshLeaderboardBadges()',context);assert.equal(playerGroup.children[0].textContent,'🗑️');
 feed=[];await vm.runInContext('refreshLeaderboardBadges()',context);assert.equal(playerGroup.hidden,true);
 const snippet=operator.slice(operator.indexOf("      const guyNight=group("),operator.indexOf("    } catch (_) {\n      if (current === operatorGeneration)"));
 const groupNode=new Elem();let args,holder='DON';
 const opContext=vm.createContext({window,document,CustomEvent:class{constructor(type){this.type=type;}},group:()=>groupNode,supabase:{rpc:async(name,p)=>{
  if(name==='arcade_guy_night_badges')return{data:['DON','SPC'].flatMap(player=>['scumbag','hero'].map(badge=>({player,badge,active:badge==='scumbag'&&player===holder})))};
  args=p;holder=p.p_action==='issue'?p.p_player:null;return {data:true};
 }}});
 vm.runInContext(snippet,opContext);
 const [badge,holderLine,load,player,issue,remove,status]=groupNode.children[0].children;
 assert.equal(issue.disabled,true);await load.listeners.click();assert.equal(holderLine.textContent,'Current holder: DON');
 assert.equal(remove.disabled,false);player.value='SPC';player.listeners.change();assert.equal(issue.textContent,'REASSIGN BADGE');await issue.listeners.click();
 assert.equal(args.p_action,'issue');assert.equal(args.p_player,'SPC');assert.equal(holderLine.textContent,'Current holder: SPC');assert.equal(window.event,'arcade-guy-night-badges-changed');
 await remove.listeners.click();assert.equal(args.p_action,'remove');assert.equal(holderLine.textContent,'No current holder.');assert.equal(remove.disabled,true);
 console.log('Guy Night leaderboard filtering, badge display, operator reassign and remove simulations passed.');
})().catch(e=>{console.error(e);process.exit(1);});
