/* Review-only replacement for production arcade-easter-egg Edge Function.
 * Deploy alongside easter-egg.js; never deploy independently.
 * GET remains public for existing read-only trophy history.
 * POST requires verified Player Pass identity, never trusts submitted initials.
 */
const origin="https://g1lgamesh20.github.io";
const headers={
 "Access-Control-Allow-Origin":origin,
 "Access-Control-Allow-Headers":"content-type,authorization,apikey,x-client-info",
 "Access-Control-Allow-Methods":"GET, POST, OPTIONS",
 "Content-Type":"application/json; charset=utf-8",
 "Cache-Control":"no-store"
};
const answer=(status:number,payload:unknown)=>new Response(JSON.stringify(payload),{status,headers});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.headers.get("origin")&&req.headers.get("origin")!==origin)return answer(403,{error:"Origin not allowed"});
 if(req.method!=="GET"&&req.method!=="POST")return answer(405,{error:"Method not allowed"});
 const url=Deno.env.get("SUPABASE_URL");
 const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const publicKey=Deno.env.get("SUPABASE_ANON_KEY");
 if(!url||!serviceKey||!publicKey)return answer(503,{error:"Claims unavailable"});
 const table=url+"/rest/v1/arcade_easter_egg_claims";
 const adminHeaders={"apikey":serviceKey,"Authorization":"Bearer "+serviceKey};
 try{
  if(req.method==="GET"){
   const response=await fetch(table+"?select=player_initials,claimed_at&order=claimed_at.asc&limit=1000",{headers:adminHeaders,signal:AbortSignal.timeout(8000)});
   if(!response.ok)return answer(503,{error:"Cannot load claims"});
   return answer(200,{schema_version:1,claims:await response.json()});
  }
  const token=(req.headers.get("authorization")||"").match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return answer(401,{error:"Activate Player Pass to claim this achievement."});
  const authResponse=await fetch(url+"/auth/v1/user",{
   headers:{"apikey":publicKey,"Authorization":"Bearer "+token},signal:AbortSignal.timeout(8000)
  });
  if(!authResponse.ok)return answer(401,{error:"Player Pass session expired."});
  const user=await authResponse.json();
  if(!user?.id)return answer(403,{error:"Verified Player Pass required."});
  // Regular Player Pass accounts use Supabase anonymous Auth; the active
  // private Player Pass device mapping, not Auth anonymity, proves identity.
  const roleResponse=await fetch(url+"/rest/v1/rpc/arcade_my_player_pass_role",{
   method:"POST",headers:{"apikey":publicKey,"Authorization":"Bearer "+token,"Content-Type":"application/json"},
   body:"{}",signal:AbortSignal.timeout(8000)
  });
  if(!roleResponse.ok)return answer(403,{error:"Active Player Pass required."});
  const rawRole=await roleResponse.json();
  const role=Array.isArray(rawRole)?rawRole[0]:rawRole;
  const player=String(role?.iscored_handle||"").trim().toUpperCase();
  if(!/^[A-Z0-9 ]{1,24}$/.test(player))return answer(403,{error:"Active Player Pass required."});
  // Prevent a caller from choosing a different handle by ignoring POST body entirely.
  const inserted=await fetch(table,{
   method:"POST",headers:{...adminHeaders,"Content-Type":"application/json","Prefer":"return=representation,resolution=ignore-duplicates"},
   body:JSON.stringify({player_initials:player}),signal:AbortSignal.timeout(8000)
  });
  if(!inserted.ok)return answer(503,{error:"Could not save the achievement. Please try again."});
  const saved=await inserted.json();
  if(saved.length===1)return answer(200,{ok:true,new_award:true,player,claimed_at:saved[0].claimed_at});
  const prior=await fetch(table+"?select=claimed_at&player_initials=eq."+encodeURIComponent(player)+"&limit=1",{headers:adminHeaders,signal:AbortSignal.timeout(8000)});
  const previous=prior.ok?await prior.json():[];
  return answer(200,{ok:true,new_award:false,player,claimed_at:previous[0]?.claimed_at??null});
 }catch(_){return answer(503,{error:"Connection unavailable. Try again shortly."})}
});
