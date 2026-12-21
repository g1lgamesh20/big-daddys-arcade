const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const start = src.indexOf('    function autoCategory(id)');
const end = src.indexOf('    function updateStatus(shownCount)',start);
assert.ok(start >= 0 && end > start);
const ctx={
  categoryChoices:['Uncategorized','Arcade','Pinball','Console','Driving','Gun','Other'],
  tagData:{'1':{category:'Driving',tags:['Arcade','Driving']},'2':{category:null,tags:['Fighting']},'3':{category:'Gun',tags:['Gun']}},
  activeTagIds:new Set(['1','2']),
  labels:{'1':{category:'Arcade'},'2':{category:'Console'},'3':{category:'Other'}},
  categoryEdits:new Map()
};
vm.createContext(ctx);
vm.runInContext(src.slice(start,end),ctx);
assert.equal(ctx.gameCategory('1'),'Driving');
assert.equal(ctx.gameCategory('2'),'Console');
assert.equal(ctx.gameCategory('3'),'Other');
assert.equal(ctx.gameCategory('4'),'Uncategorized');
assert.equal(ctx.gameTags('1').join(','),'Arcade,Driving');
assert.equal(ctx.gameTags('3').length,0);
ctx.categoryEdits.set('2','Other');
ctx.categoryEdits.set('1','Pinball');
assert.equal(ctx.gameCategory('2'),'Other');
assert.equal(ctx.gameCategory('1'),'Driving');
assert.ok(src.includes('categoryPicker.disabled=!!mapped'));
assert.ok(src.includes("fetch('iscored-game-tags.json'"));
console.log('Game category UI fallback, tag authority and absent game tests passed.');
