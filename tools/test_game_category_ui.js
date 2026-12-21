const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const start = src.indexOf('    function autoCategory(id)');
const end = src.indexOf('    function compareChallengeExclusions(savedIds, data)',start);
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

const compareStart=src.indexOf('    function compareChallengeExclusions(savedIds, data)');
const compareEnd=src.indexOf('    const migration=panel.querySelector',compareStart);
assert.ok(compareStart>=0&&compareEnd>compareStart);
vm.runInContext(src.slice(compareStart,compareEnd),ctx);
const compare=(saved,data)=>JSON.parse(JSON.stringify(ctx.compareChallengeExclusions(saved,data)));
const fixture={schema_version:1,active_ids:['10','11','12','13'],unavailable_tag_ids:[],games:{
  '10':{tags:['Pinball','Challenge Excluded']},'11':{tags:['Arcade']},
  '12':{tags:['Driving','challenge excluded']},'13':{tags:['Console']}
}};
let report=compare(['10','11','1'],fixture);
assert.deepEqual(report.matched,['10']);
assert.deepEqual(report.needs,['11']);
assert.deepEqual(report.extra,['12']);
assert.deepEqual(report.absent,['1']);
assert.equal(report.ready,false);
fixture.games['11'].tags.push('Challenge Excluded');
fixture.games['12'].tags=['Driving'];
report=compare(['10','11','1'],fixture);
assert.equal(report.ready,true);
fixture.unavailable_tag_ids=['10'];
report=compare(['10','11','1'],fixture);
assert.equal(report.ready,false);
assert.deepEqual(report.unverified,['10']);
fixture.unavailable_tag_ids=[];
delete fixture.games['13'];
assert.equal(compare(['10','11','1'],fixture).ready,false);
assert.equal(compare(['10','10'],fixture),null);
assert.equal(compare(['10'],{...fixture,active_ids:[]}),null);
console.log('Challenge-tag migration: exact match, extra tags, retained absent IDs and unavailable-data safeguards passed.');
