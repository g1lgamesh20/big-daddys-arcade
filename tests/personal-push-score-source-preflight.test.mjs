import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const code=await readFile(new URL("../personal-push-score-source-preflight.js",import.meta.url),"utf8");
const {validateCurrentScoreSource}=await import("data:text/javascript,"+encodeURIComponent(code));
const score={id:1,name:"VJG",game:5,gameName:"Test Game",score:100};
const good={payload:{scores:[score]},fetchedAt:"2026-12-01T12:00:00Z",
 now:"2026-12-01T12:02:00Z",sourceUrl:"https://www.iscored.info/api/G1LGAMESH/getAllScores",
 approvalSemanticsConfirmed:true};
test("recent structurally valid full feed passes only with approval contract",()=>{
 assert.equal(validateCurrentScoreSource(good).ok,true);
 assert.equal(validateCurrentScoreSource({...good,approvalSemanticsConfirmed:false}).ok,false);
});
test("reject stale, future, insecure or spoofed sources",()=>{
 for(const x of [
  {...good,now:"2026-12-01T12:20:00Z"},
  {...good,now:"2026-12-01T11:59:00Z"},
  {...good,sourceUrl:"http://www.iscored.info/api/G1LGAMESH/getAllScores"},
  {...good,sourceUrl:"https://www.iscored.info.evil.test/api/G1LGAMESH/getAllScores"},
 ])assert.equal(validateCurrentScoreSource(x).ok,false);
});
test("reject empty, invalid and duplicate score IDs rather than partial ranking",()=>{
 for(const payload of [{scores:[]},{scores:[score,{...score}]},
  {scores:[{...score,score:-1}]},{scores:[{...score,name:""}]}])
  assert.equal(validateCurrentScoreSource({...good,payload}).ok,false);
});
