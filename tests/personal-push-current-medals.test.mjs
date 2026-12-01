import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../personal-push-current-medals.js",import.meta.url),"utf8");
const {buildCurrentMedalIndex,resolveCurrentMedal}=await import("data:text/javascript,"+encodeURIComponent(source));
const score=(id,name,game,value,date="2026-12-01")=>({id,name,game,gameName:"Test Game",score:value,date});
test("current ranking uses best score per player per game and competition ties",()=>{
 const raw={scores:[score(1,"DON",9,1000),score(2,"DON",9,900),score(3,"POD",9,900),
 score(4,"ACE",9,900),score(5,"BOB",9,700)]};
 const idx=buildCurrentMedalIndex(raw,{trustedSource:true});
 assert.equal(resolveCurrentMedal(idx,1).rank,1);
 assert.equal(resolveCurrentMedal(idx,3).rank,2);
 assert.equal(resolveCurrentMedal(idx,4).rank,2);
 assert.equal(resolveCurrentMedal(idx,5),null);
 assert.equal(resolveCurrentMedal(idx,2),null);
});
test("untrusted or incomplete feed cannot grant medals",()=>{
 assert.equal(buildCurrentMedalIndex({scores:[score(1,"DON",9,100)]}).size,0);
 assert.equal(buildCurrentMedalIndex({scores:null},{trustedSource:true}).size,0);
});
test("conflicting score IDs are excluded",()=>{
 const idx=buildCurrentMedalIndex({scores:[score(8,"DON",9,100),score(8,"POD",9,100)]},{trustedSource:true});
 assert.equal(resolveCurrentMedal(idx,8),null);
});
test("a former medal holder drops out after new scores",()=>{
 const raw={scores:[score(1,"DON",9,100),score(2,"POD",9,90),score(3,"ACE",9,80),score(4,"BOB",9,70)]};
 assert.equal(resolveCurrentMedal(buildCurrentMedalIndex(raw,{trustedSource:true}),3).rank,3);
 raw.scores.push(score(5,"ZED",9,95));
 assert.equal(resolveCurrentMedal(buildCurrentMedalIndex(raw,{trustedSource:true}),3),null);
});
