import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../personal-push-provider-outcome.js",import.meta.url),"utf8");
const {classifyPersonalPushProviderOutcome:classify}=await import("data:text/javascript,"+encodeURIComponent(source));
test("accepted 200 with valid provider ID is sent",()=>{
 assert.deepEqual(classify({httpStatus:200,responseParsed:true,providerId:"12345678-abcd"}),
 {status:"sent",reason:"provider-accepted",retry:false});
});
test("successful HTTP without valid confirmation is uncertain",()=>{
 for(const data of [{httpStatus:200,responseParsed:false},
 {httpStatus:202,responseParsed:true},{httpStatus:200,responseParsed:true,providerId:"?"}]){
  assert.deepEqual(classify(data),{status:"failed",reason:"provider-outcome-uncertain",retry:false});
 }
});
test("transport failure and unknown HTTP status never retry",()=>{
 for(const data of [{transportError:true},{httpStatus:null},{httpStatus:0}]){
  assert.equal(classify(data).reason,"provider-outcome-uncertain");
  assert.equal(classify(data).retry,false);
 }
});
test("timeout, rate limiting and server errors are uncertain",()=>{
 for(const httpStatus of [408,429,500,502,503,504]){
  const r=classify({httpStatus});assert.equal(r.reason,"provider-outcome-uncertain");
  assert.equal(r.retry,false);
 }
});
test("explicit 4xx rejection fails without retry",()=>{
 for(const httpStatus of [400,401,403,404,422]){
  assert.deepEqual(classify({httpStatus}),
   {status:"failed",reason:"provider-rejected",retry:false});
 }
});
