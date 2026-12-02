/* REVIEW ONLY. Pure send-time social-event revalidation; no database or provider calls.
 * The caller must independently fetch fresh moderation and authoritative medal
 * state. Caller assertions alone are not a trusted production verifier.
 */
const positive=v=>Number.isSafeInteger(v)&&v>0;
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function decideSocialPushDelivery({
 event,source,medal,recipientPlayerId,moderationChecked=false,
 medalChecked=false,enabled=false
}={}){
 const reject=reason=>({send:false,reason});
 if(!enabled)return reject("disabled");
 if(!event||event.kind!=="medal_trash_talk"||event.status!=="reserved"||
    !positive(event.score_id)||!uuid(event.recipient_player_id)||
    !uuid(recipientPlayerId)||event.recipient_player_id!==recipientPlayerId)
   return reject("invalid-reserved-event");
 if(moderationChecked!==true||medalChecked!==true)
   return reject("verification-required");
 if(!source||!positive(source.id)||source.score_id!==event.score_id||
    source.is_hidden!==false||source.is_deleted!==false||
    typeof source.player_initials!=="string"||
    !/^[A-Z0-9 ]{1,24}$/.test(source.player_initials.trim().toUpperCase()))
   return reject("source-removed-or-uncertain");
 if(event.event_key!=="medal-trash-talk:comment:"+source.id)
   return reject("source-identity-mismatch");
 if(!medal||medal.scoreId!==event.score_id||medal.verified!==true||
    medal.isMedal!==true||!uuid(medal.ownerPlayerId)||
    medal.ownerPlayerId!==event.recipient_player_id)
   return reject("medal-no-longer-owned");
 if(typeof medal.ownerHandle!=="string"||
    medal.ownerHandle.trim().toUpperCase()===source.player_initials.trim().toUpperCase())
   return reject("self-notification");
 return {send:true,reason:"eligible"};
}
