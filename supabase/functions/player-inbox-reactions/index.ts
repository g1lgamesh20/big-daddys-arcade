import { createClient } from "npm:@supabase/supabase-js@2";
import { requestedScoreIds, ownApprovedScoreIds, publicInboxReactionRows } from "./policy.ts";

// Restricted personal Inbox endpoint. Existing public social totals remain unchanged.
const origin = "https://g1lgamesh20.github.io";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "private, no-store",
  "Vary": "Origin",
};
const reply = (status: number, data: object) => new Response(JSON.stringify(data), {status,headers});
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null,{status:204,headers});
  if (req.method !== "POST" || req.headers.get("origin") !== origin) return reply(403,{ok:false});
  const auth = req.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+$/i.test(auth)) return reply(401,{ok:false});
  const token=auth.replace(/^Bearer\s+/i,"");
  const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_ANON_KEY"), service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url||!key||!service) return reply(503,{ok:false});
  // Verify identity using Auth and the existing active-device Player Pass role,
  // including a redeemed anonymous session (not an unregistered guest).
  const caller=createClient(url,key,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await caller.auth.getUser(token);
  if(authError||!user) return reply(401,{ok:false});
  async function playerHandle(){
    const {data,error}=await caller.rpc("arcade_my_player_pass_role");
    const row=Array.isArray(data)?data[0]:data;
    return !error&&typeof row?.iscored_handle==="string"&&/^[A-Z0-9 ]{1,3}$/.test(row.iscored_handle)?row.iscored_handle:null;
  }
  const handle=await playerHandle();
  if(!handle) return reply(403,{ok:false});
  let body;try{body=await req.json()}catch{return reply(400,{ok:false})}
  const requested=requestedScoreIds(body?.score_ids);
  if(!requested) return reply(400,{ok:false});
  // The client-provided list is just a filter; never trust it as proof of ownership.
  let approved:unknown[];
  try{
    const res=await fetch("https://www.iScored.info/api/G1LGAMESH/getAllScores",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
    if(!res.ok)throw Error("feed");
    const feed=await res.json();
    if(!Array.isArray(feed?.scores))throw Error("shape");
    approved=feed.scores;
  }catch{return reply(503,{ok:false})}
  const owned=ownApprovedScoreIds(approved,handle,requested);
  if(!owned.length) return reply(200,{ok:true,score_ids:[],reactions:[]});
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.from("arcade_reactions")
    .select("score_id,player_initials,reaction,created_at,updated_at")
    .in("score_id",owned.map(Number))
    .order("updated_at",{ascending:false}).limit(200);
  if(error) return reply(503,{ok:false});
  // A device may have been revoked while the approved-score lookup was running.
  if(await playerHandle()!==handle) return reply(403,{ok:false});
  return reply(200,{ok:true,score_ids:owned,reactions:publicInboxReactionRows(data??[],owned)});
});
