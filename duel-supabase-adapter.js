/* Duel Mode — Supabase Player Pass adapter (DRAFT, NOT LOADED).
 * The two RPC endpoints below must be implemented and security-reviewed
 * before this module is mounted. This module never trusts browser initials.
 * Anonymous Supabase sessions are permitted ONLY with an active server-verified Player Pass.
 * Server must derive auth.uid(), verify active Player Pass, enforce opponent
 * ownership, deadlines, status transitions and idempotency atomically.
 */
export function createDuelSupabaseBackend({supabase}={}){
 if(!supabase?.auth?.getUser||!supabase?.rpc)
  throw new TypeError("A configured Supabase auth client is required");
 let verified=false;
 let sessionUserId=null;
 let verifiedHandle=null;
 let generation=0;
 async function verify(){
  const ticket=++generation;
  verified=false;sessionUserId=null;verifiedHandle=null;
  const {data:userData,error:userError}=await supabase.auth.getUser();
  if(ticket!==generation||userError||!userData?.user?.id)return false;
  const {data:roleData,error:roleError}=await supabase.rpc("arcade_my_player_pass_role");
  if(ticket!==generation||roleError)return false;
  const role=Array.isArray(roleData)?roleData[0]:roleData;
  if(!role?.iscored_handle)return false;
  sessionUserId=userData.user.id;verifiedHandle=role.iscored_handle;verified=true;return true;
 }
 function revoke(){++generation;verified=false;sessionUserId=null;verifiedHandle=null;}
 async function listMine(){
  if(!verified||!sessionUserId)throw new Error("Verified Player Pass required");
  const {data,error}=await supabase.rpc("arcade_duel_my_pending");
  if(error)throw new Error("Unable to load Duel invitations");
  if(!Array.isArray(data))throw new Error("Invalid Duel inbox response");
  return data;
 }
 async function announcePublic(duelId,eventType){
  // Server re-verifies the Player Pass, event ownership and event existence.
  // Never trust caller-supplied names or push content.
  try{
   const {data:session}=await supabase.auth.getSession();
   const jwt=session?.session?.access_token;
   if(!jwt)return "no-session";
   const response=await fetch("https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/duel-public-announcement-push",{
    method:"POST",headers:{"Content-Type":"application/json",apikey:"sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi",Authorization:"Bearer "+jwt},
    body:JSON.stringify({duel_id:duelId,event_type:eventType})
   });
   const data=await response.json();
   return response.ok?(data.push||"already-announced"):"unavailable";
  }catch{return "unavailable";}
 }
 async function respond({challengeId,action}={}){
  if(!verified||!sessionUserId||!['accept','decline'].includes(action)||
     typeof challengeId!=='string'||!/^[0-9a-f-]{36}$/i.test(challengeId))
   return {ok:false};
  const {data,error}=await supabase.rpc("arcade_duel_respond",{
   p_challenge_id:challengeId,p_decision:action
  });
  if(error)return {ok:false};
  const response=Array.isArray(data)?data[0]:data;
  if(response?.ok===true)await announcePublic(challengeId,action==="accept"?"accepted":"declined");
  return {ok:response?.ok===true};
 }
 async function listEligibleOpponents(){
  if(!verified||!sessionUserId)throw new Error("Verified Player Pass required");
  const {data,error}=await supabase.rpc("arcade_duel_eligible_opponents");
  if(error||!Array.isArray(data))throw new Error("Unable to load Duel rivals");
  return data.map(p=>({id:p.id,name:p.name,eligible:p.eligible===true,self:p.self===true}));
 }
 async function listEligibleGames(){
  if(!verified||!sessionUserId)throw new Error("Verified Player Pass required");
  const {data,error}=await supabase.rpc("arcade_duel_eligible_games");
  if(error||!Array.isArray(data))throw new Error("Unable to load Duel games");
  const r=await fetch('./iscored-game-tags.json',{cache:'no-store'});
  if(!r.ok)throw new Error("Unable to load game availability");
  const tags=await r.json();
  if(tags?.schema_version!==1||!tags.games||!Array.isArray(tags.active_ids)||tags.active_ids.length<300||!Array.isArray(tags.unavailable_tag_ids))throw new Error("Game availability is incomplete");
  const active=new Set(tags.active_ids),unavailable=new Set(tags.unavailable_tag_ids);
  const playable=id=>id!=='1'&&active.has(id)&&!unavailable.has(id)&&Array.isArray(tags.games[id]?.tags)&&tags.games[id].tags.every(t=>typeof t==='string'&&t.trim().toLowerCase()!=='unplayable');
  return data.filter(g=>playable(String(g.id))).map(g=>({id:Number(g.id),name:g.name,eligible:g.eligible===true}));
 }
 async function createInvitation({opponentId,gameId,oathAccepted,requestKey}={}){
  if(!verified||!sessionUserId||typeof opponentId!=="string"||
     !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(opponentId)||
     !Number.isSafeInteger(gameId)||gameId<=0||oathAccepted!==true||
     typeof requestKey!=="string"||
     !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestKey))
   return {ok:false};
  const {data,error}=await supabase.functions.invoke("duel-create-with-bests",{body:{
   p_opponent_id:opponentId,p_game_id:gameId,
   p_oath_accepted:true,p_request_key:requestKey
  }});
  if(error)return {ok:false};
  const result=Array.isArray(data)?data[0]:data;
  let push="not-requested";
  if(result?.ok===true&&result?.id&&!result.replayed){
   try{
    const {data:session}=await supabase.auth.getSession();
    const jwt=session?.session?.access_token;
    if(jwt){
     const response=await fetch("https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/duel-private-invite-push",{
      method:"POST",headers:{"Content-Type":"application/json",apikey:"sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi",Authorization:"Bearer "+jwt},
      body:JSON.stringify({duel_id:result.id})
     });
     const body=await response.json();
     push=response.ok?(body.push||"not-delivered"):"unavailable";
    }else push="no-session";
   }catch{push="unavailable";}
  }
  const publicPush=result?.ok===true&&result?.id&&!result.replayed
   ?await announcePublic(result.id,"issued"):"not-requested";
  return {ok:result?.ok===true,id:result?.id||null,replayed:result?.replayed===true,push,publicPush};
 }
 return {verify,revoke,isVerified:()=>verified,getVerifiedHandle:()=>verified?verifiedHandle:null,listMine,respond,
  listEligibleOpponents,listEligibleGames,createInvitation};
}
