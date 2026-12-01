import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const pre=await readFile(new URL("../personal-push-score-source-preflight.js",import.meta.url),"utf8");
const preUrl="data:text/javascript,"+encodeURIComponent(pre);
const source=(await readFile(new URL("../personal-push-iscored-fetch.js",import.meta.url),"utf8"))
 .replace('"./personal-push-score-source-preflight.js"',JSON.stringify(preUrl));
const {fetchCurrentIscoredScores:read}=await import("data:text/javascript,"+encodeURIComponent(source));
const endpoint="https://www.iscored.info/api/G1LGAMESH/getAllScores";
const data={scores:[{id:12,name:"DON",game:1,gameName:"Galaga",score:10000}]};
const clock=()=>new Date("2026-12-01T13:00:00Z");
function response(payload=data,overrides={}){
 const bytes=new TextEncoder().encode(JSON.stringify(payload));
 return {ok:true,status:200,url:endpoint,
   headers:{get:k=>k==="content-type"?"application/json":null},
   body:{getReader:()=>{let sent=false;return {
     read:async()=>sent?{done:true}:{done:false,value:(sent=true,bytes)},
     cancel:async()=>{}
   }}},...overrides};
}
test("OFF default makes no network request",async()=>{
 assert.deepEqual(await read({fetchImpl:()=>{throw Error("network")}}),{mode:"disabled"});
});
test("unconfirmed approval semantics blocks network request",async()=>{
 await assert.rejects(read({enabled:true,fetchImpl:()=>{throw Error("network")}}),/approval semantics/);
});
test("fixed HTTPS endpoint, no redirects and verified structure",async()=>{
 let args;
 const result=await read({enabled:true,approvalSemanticsConfirmed:true,now:clock,
   fetchImpl:async(...a)=>(args=a,response())});
 assert.equal(args[0],endpoint);assert.equal(args[1].redirect,"error");
 assert.equal(result.scoreCount,1);
 assert.equal(result.mode,"verified-structure-only");
});
test("redirected final URL is rejected",async()=>{
 await assert.rejects(read({enabled:true,approvalSemanticsConfirmed:true,now:clock,
   fetchImpl:async()=>response(data,{url:"https://example.com/scores"})}),/URL mismatch/);
});
test("wrong content type is rejected",async()=>{
 await assert.rejects(read({enabled:true,approvalSemanticsConfirmed:true,now:clock,
   fetchImpl:async()=>response(data,{headers:{get:()=> "text/html"}})}),/not JSON/);
});
test("invalid or empty feed rejected",async()=>{
 await assert.rejects(read({enabled:true,approvalSemanticsConfirmed:true,now:clock,
   fetchImpl:async()=>response({scores:[]})}),/missing-or-empty-scores/);
});
test("oversized streamed body rejected",async()=>{
 const bytes=new Uint8Array(2048);
 const stream={getReader:()=>({read:async()=>({done:false,value:bytes}),cancel:async()=>{}})};
 await assert.rejects(read({enabled:true,approvalSemanticsConfirmed:true,now:clock,maxBytes:1024,
   fetchImpl:async()=>response(data,{body:stream})}),/byte limit/);
});
