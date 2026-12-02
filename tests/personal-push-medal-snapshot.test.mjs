import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../personal-push-medal-snapshot.js",import.meta.url),"utf8");
const {buildTrustedMedalScoreIndex,resolveTrustedMedal}=await import("data:text/javascript,"+encodeURIComponent(source));
const sample={alerts:[
  {id:"391852",player:"SPC",rank:1,medal:"gold"},
  {id:"391617",player:"VJG",rank:2,medal:"silver"},
]};
test("trusted snapshot resolves exact medal owner",()=>{
  const idx=buildTrustedMedalScoreIndex(sample,{trustedSource:true});
  assert.equal(resolveTrustedMedal(idx,391852).ownerHandle,"SPC");
  assert.equal(resolveTrustedMedal(idx,"391617").ownerHandle,"VJG");
  assert.equal(resolveTrustedMedal(idx,"99999"),null);
});
test("untrusted or missing snapshot is never an authority",()=>{
  assert.equal(buildTrustedMedalScoreIndex(sample).size,0);
  assert.equal(buildTrustedMedalScoreIndex({alerts:null},{trustedSource:true}).size,0);
});
test("conflicting score owners are suppressed",()=>{
  const idx=buildTrustedMedalScoreIndex({alerts:[
    {id:"42",player:"DON",rank:1,medal:"gold"},
    {id:"42",player:"POD",rank:1,medal:"gold"},
    {id:"42",player:"DON",rank:1,medal:"gold"},
  ]},{trustedSource:true});
  assert.equal(resolveTrustedMedal(idx,42),null);
});
test("invalid IDs and ranks are excluded",()=>{
  const idx=buildTrustedMedalScoreIndex({alerts:[
    {id:"4.2",player:"DON",rank:1,medal:"gold"},
    {id:"43",player:"DON",rank:4,medal:"gold"},
    {id:"44",player:"DON",rank:2,medal:"silver"},
  ]},{trustedSource:true});
  assert.equal(idx.size,1);
});
