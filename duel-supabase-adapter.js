/* Duel Mode — Supabase Player Pass adapter (DRAFT, NOT LOADED).
 * The two RPC endpoints below must be implemented and security-reviewed
 * before this module is mounted. This module never trusts browser initials.
 * Server must derive auth.uid(), verify active Player Pass, enforce opponent
 * ownership, deadlines, status transitions and idempotency atomically.
 */
export function createDuelSupabaseBackend({supabase}={}){
 if(!supabase?.auth?.getUser||!supabase?.rpc)
  throw new TypeError("A configured Supabase auth client is required");
 let verified=false;
 let sessionUserId=null;
 let generation=0;
 async function verify(){
  const ticket=++generation;
  verified=false;sessionUserId=null;
  const {data:userData,error:userError}=await supabase.auth.getUser();
  if(ticket!==generation||userError||!userData?.user?.id||userData.user.is_anonymous)return false;
  const {data:roleData,error:roleError}=await supabase.rpc("arcade_my_player_pass_role");
  if(ticket!==generation||roleError)return false;
  const role=Array.isArray(roleData)?roleData[0]:roleData;
  if(!role?.iscored_handle)return false;
  sessionUserId=userData.user.id;verified=true;return true;
 }
 function revoke(){++generation;verified=false;sessionUserId=null;}
 async function listMine(){
  if(!verified||!sessionUserId)throw new Error("Verified Player Pass required");
  const {data,error}=await supabase.rpc("arcade_duel_my_pending");
  if(error)throw new Error("Unable to load Duel invitations");
  if(!Array.isArray(data))throw new Error("Invalid Duel inbox response");
  return data;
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
  return {ok:response?.ok===true};
 }
 return {verify,revoke,isVerified:()=>verified,listMine,respond};
}
