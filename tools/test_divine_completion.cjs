const assert=require('node:assert/strict'),{evaluate}=require('./divine_completion.cjs');
const day='2026-12-06',now=new Date(day+'T17:00:00Z');
const base={schema_version:1,awards:[]},row={id:'divine_god_of_war:DON',type:'divine_god_of_war',player:'DON',date:day};
assert.deepEqual(evaluate(base,[],now),[]);
const awarded=evaluate(base,[row],now);assert.equal(awarded.length,1);assert.equal(awarded[0].type,row.type);
assert.deepEqual(evaluate({schema_version:1,awards:awarded},[row],now),[]);
assert.throws(()=>evaluate(base,[{...row,id:'bad'}],now));
console.log('PASS Divine completion fail-closed and permanent Duel projection');
