/* REVIEW ONLY. Fetch current recipient eligibility for a Props digest.
 * This never verifies individual reactions, score ownership or moderation.
 * The caller must separately verify every digest item before sending.
 * No provider calls or writes. OFF unless explicitly enabled.
 */
import {resolvePersonalPushPreference} from "./personal-push-preference-resolver.js";
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export async function resolvePropsDigestRecipient({
 db,digest,enabled=false
}={}){
 const reject=reason=>({eligible:false,reason,targets:[],preference:false});
 if(!enabled)return reject("disabled");
 if(!db||typeof db.rpc!=="function"||!digest||
    !Number.isSafeInteger(digest.digest_id)||digest.digest_id<=0||
    !uuid(digest.recipient_player_id)||
    !Number.isSafeInteger(digest.props_count)||digest.props_count<=0||
    digest.props_count>500)return reject("invalid-digest");
 try{
  const pref=await resolvePersonalPushPreference({
   db,playerId:digest.recipient_player_id,kind:"medal_props",enabled:true
  });
  if(pref.allowed!==true)return reject("preference-disabled-or-unknown");
  const {data,error}=await db.rpc("arcade_personal_push_targets",{
   p_player_id:digest.recipient_player_id
  });
  if(error||!Array.isArray(data))return reject("targets-unavailable");
  const targets=[];
  for(const row of data){
   const id=row?.subscription_id;
   if(typeof id!=="string"||!/^[a-zA-Z0-9-]{8,200}$/.test(id))
     return reject("invalid-target");
   if(!targets.includes(id))targets.push(id);
  }
  if(!targets.length)return reject("no-active-targets");
  return {eligible:true,reason:"recipient-eligible",targets,preference:true};
 }catch{return reject("recipient-lookup-error")}
}
