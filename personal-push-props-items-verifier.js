/* REVIEW ONLY. Validate every reserved Props item against its current reaction
 * history and current medal ownership. No sends, writes or browser inputs.
 * Caller must independently verify approved iScored snapshot freshness.
 */
import {resolveCurrentMedalRecipient} from "./personal-push-medal-recipient.js";
const positive=v=>Number.isSafeInteger(v)&&v>0;
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export async function verifyPropsDigestItems({
 db,digest,medalIndex,sourceVerified=false,enabled=false
}={}){
 const reject=reason=>({verified:false,reason});
 if(!enabled)return reject("disabled");
 if(sourceVerified!==true)return reject("unverified-score-source");
 if(!db||typeof db.rpc!=="function"||typeof db.from!=="function"||
    !positive(digest?.digest_id)||!positive(digest?.props_count)||
    digest.props_count>500||!uuid(digest?.recipient_player_id))
   return reject("invalid-digest");
 try{
  const {data:items,error}=await db.rpc("arcade_personal_push_props_items",{
   p_digest_id:digest.digest_id
  });
  if(error||!Array.isArray(items)||items.length!==digest.props_count)
   return reject("digest-items-missing-or-changed");
  const seen=new Set();
  for(const item of items){
   if(!positive(item.outbox_id)||seen.has(item.outbox_id)||
      item.recipient_player_id!==digest.recipient_player_id||
      !positive(item.score_id))return reject("invalid-digest-item");
   seen.add(item.outbox_id);
   const match=typeof item.event_key==="string"&&
     /^medal-props:reaction-event:([1-9][0-9]*)$/.exec(item.event_key);
   const eventId=match?Number(match[1]):NaN;
   if(!positive(eventId))return reject("invalid-reaction-key");
   const {data:reaction,error:reactionError}=await db.from("arcade_reaction_events")
     .select("id,reaction_id,score_id,player_initials,event_action,new_reaction")
     .eq("id",eventId).maybeSingle();
   if(reactionError||!reaction||reaction.id!==eventId||
      !positive(reaction.reaction_id)||reaction.score_id!==item.score_id||
      reaction.event_action!=="add"||!reaction.new_reaction||
      typeof reaction.player_initials!=="string")
     return reject("reaction-removed-or-uncertain");
   const {data:latest,error:latestError}=await db.from("arcade_reaction_events")
     .select("id,reaction_id,score_id,player_initials,event_action,new_reaction")
     .eq("reaction_id",reaction.reaction_id).order("id",{ascending:false}).limit(1);
   if(latestError||!Array.isArray(latest)||latest.length!==1||
      latest[0].id!==reaction.id||latest[0].reaction_id!==reaction.reaction_id||
      latest[0].score_id!==reaction.score_id||
      latest[0].player_initials!==reaction.player_initials||
      latest[0].new_reaction!==reaction.new_reaction||
      latest[0].event_action!=="add")
     return reject("reaction-changed-or-removed");
   const owner=await resolveCurrentMedalRecipient({
    db,medalIndex,scoreId:item.score_id,
    expectedPlayerId:digest.recipient_player_id,
    sourceVerified:true,enabled:true
   });
   if(!owner.verified)return reject(owner.reason);
   if(owner.medal.ownerHandle.trim().toUpperCase()===
      reaction.player_initials.trim().toUpperCase())
     return reject("self-props");
  }
  return {verified:true,reason:"items-current"};
 }catch{return reject("verification-error")}
}
