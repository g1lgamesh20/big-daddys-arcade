/* REVIEW ONLY: server-side iScored fetch adapter; no scheduler or sending.
 * Caller must independently establish that API scores are admin-approved.
 * Do not allow user-controlled URLs, redirects, or origin metadata.
 */
import {validateCurrentScoreSource} from "./personal-push-score-source-preflight.js";
const SOURCE="https://www.iscored.info/api/G1LGAMESH/getAllScores";
export async function fetchCurrentIscoredScores({
 fetchImpl,now=()=>new Date(),approvalSemanticsConfirmed=false,
 enabled=false,timeoutMs=10000,maxBytes=8*1024*1024
}={}){
 if(!enabled)return {mode:"disabled"};
 if(approvalSemanticsConfirmed!==true)
   throw Error("iScored approval semantics not independently confirmed");
 if(typeof fetchImpl!=="function"||typeof now!=="function"||
    !Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>30000||
    !Number.isSafeInteger(maxBytes)||maxBytes<1024||maxBytes>8*1024*1024)
   throw Error("Invalid trusted fetch configuration");
 const controller=new AbortController();
 let timeout;
 try{
   // External timeout signal is independent of response-body completion.
   timeout=setTimeout(()=>controller.abort(),timeoutMs);
   const response=await fetchImpl(SOURCE,{
     method:"GET",redirect:"error",signal:controller.signal,
     headers:{Accept:"application/json"}
   });
   if(!response?.ok||response.status!==200)
     throw Error("iScored source HTTP failure");
   const type=response.headers?.get("content-type")||"";
   if(!/^application\/json(?:\s*;|\s*$)/i.test(type))
     throw Error("iScored source is not JSON");
   // Require final URL to be the exact approved endpoint, even if fetch
   // implementation ignores redirect:error.
   if(response.url!==SOURCE)throw Error("iScored source URL mismatch");
   const declared=response.headers?.get("content-length");
   if(declared!==null&&declared!==undefined&&declared!==""&&
      (!/^\d+$/.test(declared)||Number(declared)>maxBytes))
     throw Error("iScored source exceeds byte limit");
   if(!response.body?.getReader)throw Error("Streaming body required");
   const reader=response.body.getReader(),chunks=[];
   let total=0;
   while(true){
     const {done,value}=await reader.read();
     if(done)break;
     if(!(value instanceof Uint8Array))throw Error("Invalid response chunk");
     total+=value.byteLength;
     if(total>maxBytes){await reader.cancel().catch(()=>{});throw Error("iScored source exceeds byte limit");}
     chunks.push(value);
   }
   const bytes=new Uint8Array(total);let offset=0;
   for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
   const payload=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
   const timestamp=now();
   if(!(timestamp instanceof Date)||!Number.isFinite(timestamp.getTime()))
     throw Error("Invalid trusted clock");
   const fetchedAt=timestamp.toISOString();
   const scoreSource={sourceUrl:SOURCE,fetchedAt,now:fetchedAt,
     approvalSemanticsConfirmed:true};
   const check=validateCurrentScoreSource({payload,...scoreSource});
   if(!check.ok)throw Error("Current iScored source rejected: "+check.reason);
   return {mode:"verified-structure-only",currentScores:payload,scoreSource,
     scoreCount:check.scoreCount};
 }finally{if(timeout!==undefined)clearTimeout(timeout);}
}
