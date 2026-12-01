/* REVIEW ONLY. Resolve a current iScored medal owner to exactly one
 * active Player Pass identity at send time. No sender, no browser input.
 * The caller must supply an independently verified current score snapshot.
 */
import {resolveCurrentMedal} from "./personal-push-current-medals.js";
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export async function resolveCurrentMedalRecipient({
 db,medalIndex,scoreId,expectedPlayerId,sourceVerified=false,enabled=false
}={}){
 const reject=reason=>({verified:false,reason,medal:null});
 if(!enabled)return reject("disabled");
 if(sourceVerified!==true)return reject("unverified-source");
 if(!db||typeof db.schema!=="function"||!uuid(expectedPlayerId)||
    !Number.isSafeInteger(scoreId)||scoreId<=0)
   throw Error("Invalid medal recipient lookup");
 const medal=resolveCurrentMedal(medalIndex,scoreId);
 if(!medal||medal.verified!==true||medal.isMedal!==true||
    typeof medal.ownerHandle!=="string"||
    !/^[A-Z0-9 ]{1,24}$/.test(medal.ownerHandle))
   return reject("medal-missing-or-displaced");
 const {data,error}=await db.schema("arcade_private").from("player_pass_players")
   .select("id,iscored_handle")
   .eq("iscored_handle",medal.ownerHandle).limit(2);
 if(error||!Array.isArray(data))throw Error("Player Pass owner lookup failed");
 if(data.length!==1||!uuid(data[0]?.id)||
    data[0].iscored_handle!==medal.ownerHandle||
    data[0].id!==expectedPlayerId)
   return reject("recipient-ambiguous-or-changed");
 return {verified:true,reason:"eligible",medal:{
   ...medal,ownerPlayerId:data[0].id
 }};
}
