const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../duel-invitation-composer.js'),'utf8').replace(/^import .*;\r?\n/gm,'').replace(/export function /g,'function ');
const ctx={};vm.createContext(ctx);vm.runInContext(src+';globalThis.pick=randomEligibleRival;',ctx);
const a='11111111-1111-1111-1111-111111111111',b='22222222-2222-2222-2222-222222222222';
const roster=[{id:a,eligible:true},{id:b,eligible:true},{id:a,eligible:true},{id:'33333333-3333-3333-3333-333333333333',eligible:true,self:true},{id:'44444444-4444-4444-4444-444444444444',eligible:false},{id:'bad',eligible:true}];
assert.equal(ctx.pick(roster,()=>0),a);assert.equal(ctx.pick(roster,()=>.49),a);assert.equal(ctx.pick(roster,()=>.5),b);assert.equal(ctx.pick(roster,()=>.999),b);assert.equal(ctx.pick([],()=>0),null);
console.log('PASS random rival: uniform eligible unique IDs, excludes self and locked players, empty roster');
