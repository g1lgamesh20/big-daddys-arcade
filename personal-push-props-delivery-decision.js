/* Pure pre-send decision for a RESERVED Props digest. No provider calls.
 * Fail closed on missing preference, ambiguous targets, or stale ownership.
 */
const validId=v=>Number.isSafeInteger(v)&&v>0;
const validUuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function decidePropsDigestDelivery({
 digest,targets,preference,moderationVerified=false,
 ownershipVerified=false,enabled=false
}={}){
 const reject=(reason)=>({send:false,reason,targets:[]});
 if(!enabled)return reject("disabled");
 if(!digest||!validId(digest.digest_id)||!validUuid(digest.recipient_player_id)||
    !validId(digest.props_count)||digest.props_count>500)
   return reject("invalid-digest");
 if(moderationVerified!==true||ownershipVerified!==true)
   return reject("verification-required");
 // Absence of a stored preference is not interpreted as consent.
 if(preference!==true)return reject("preference-disabled-or-unknown");
 if(!Array.isArray(targets))return reject("targets-unavailable");
 const clean=[];
 for(const value of targets){
   if(typeof value!=="string"||!/^[a-zA-Z0-9-]{8,200}$/.test(value))
     return reject("invalid-target");
   if(!clean.includes(value))clean.push(value);
 }
 if(!clean.length)return reject("no-active-targets");
 return {send:true,reason:"eligible",targets:clean,
   title:"🙌 THE ARCADE LOVES YOU!",
   body:"You received "+digest.props_count+" new Props on your medals!",
   target_url:"https://g1lgamesh20.github.io/big-daddys-arcade/#medal-club",
   idempotency_key_input:"props-digest:"+digest.digest_id+":"+digest.recipient_player_id};
}
