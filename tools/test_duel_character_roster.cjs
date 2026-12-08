const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../duel-invitation-composer.js'),'utf8').replace(/^import .*;\r?\n/gm,'').replace(/export function /g,'function ');
const ctx={};vm.createContext(ctx);vm.runInContext(src+';globalThis.roster=characterRoster;',ctx);
const p=(i,name,eligible=true,self=false)=>({id:'00000000-0000-0000-0000-'+String(i).padStart(12,'0'),name,eligible,self});
const a=p(1,'A'),b=p(2,'B'),c=p(3,'C'),d=p(4,'D',false),e=p(5,'E',true,true);
assert.equal(JSON.stringify(ctx.roster([c,b,a,d,e,a]).map(x=>x.name)),JSON.stringify(['A','RANDOM','B','C']));
assert.equal(JSON.stringify(ctx.roster([a,b]).map(x=>x.name)),JSON.stringify(['A','RANDOM','B']));
assert.equal(ctx.roster([d,e]).length,0);
console.log('PASS character roster: sorted, dynamic, centered Random, excludes self and locked, deduplicates');
