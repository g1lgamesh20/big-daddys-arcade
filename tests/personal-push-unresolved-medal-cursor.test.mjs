import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../personal-push-social-processor.js",import.meta.url),"utf8");
test("unresolved medal ownership holds cursor before enqueue",()=>{
 const unresolved=source.indexOf('if(!resolveCurrentMedal(currentMedals,row.score_id))');
 const enqueue=source.indexOf("const result=await enqueueVerifiedPersonalPushEvents");
 const checkpoint=source.indexOf("await advancePersonalPushCursor");
 assert.ok(unresolved>0 && unresolved<enqueue && enqueue<checkpoint);
 assert.match(source,/resolveCurrentMedal\(currentMedals,row\.score_id\)/);
});
test("trusted score preflight is still required before cursor processing",()=>{
 assert.ok(source.indexOf("validateCurrentScoreSource")<source.indexOf("collectSocialEvents({"));
 assert.match(source,/if\(!preflight\.ok\) throw new Error/);
});
