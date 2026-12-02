#!/usr/bin/env node
/* Server-only committed trophy -> private outbox bridge.
 * Intentionally OFF by default. Never sends OneSignal or claims outbox jobs.
 * Run only on a trusted GitHub Actions runner with a server-side service key,
 * after operator approval and staging verification.
 */
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../personal-push-outbox-adapter.js",import.meta.url),"utf8");
const {enqueueCommittedVerifiedLedgerAchievements}=await import(
  "data:text/javascript,"+encodeURIComponent(source)
);
const enabled=process.env.PERSONAL_PUSH_ACHIEVEMENT_ENQUEUE_ENABLED==="true";
if(!enabled){
  console.log("Committed achievement enqueue OFF; no database requests");
  process.exit(0);
}
const cutoff=process.env.PERSONAL_PUSH_ACTIVATED_AT;
const url=process.env.SUPABASE_URL;
const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!cutoff||!url||!key)
  throw new Error("Missing server-only activation cutoff or Supabase credentials");
const parsed=new URL(url);
if(parsed.protocol!=="https:"||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url))
  throw new Error("Invalid Supabase project URL");
const allowedProject=process.env.PERSONAL_PUSH_ALLOWED_PROJECT_REF;
if(allowedProject!=="ndpqwuqphxezbrvqboyw"||\n   parsed.hostname!=="ndpqwuqphxezbrvqboyw.supabase.co")
  throw new Error("Supabase project not explicitly allowed");
const ledger=JSON.parse(readFileSync(new URL("../verified-challenge-awards.json",import.meta.url),"utf8"));
const db={async rpc(name,args){
  if(name!=="arcade_personal_push_enqueue_v2")throw new Error("Unexpected RPC");
  const response=await fetch(parsed.origin+"/rest/v1/rpc/"+name,{
    method:"POST",headers:{
      apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"
    },body:JSON.stringify(args),signal:AbortSignal.timeout(10000)
  });
  if(!response.ok)return {data:null,error:{status:response.status}};
  return {data:await response.json(),error:null};
}};
const result=await enqueueCommittedVerifiedLedgerAchievements({
  ledger,cutoff,db,enabled:true
});
console.log(JSON.stringify({
  mode:"staging-enqueue-only",attempted:result.attempted,
  inserted:result.inserted,duplicates:result.duplicates,rejected:result.rejected,
  providerSends:0
}));
