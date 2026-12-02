/* REVIEW ONLY: compose existing server-side checks, no sends or DB writes.
 * medalIndex must come from a freshly verified approved iScored snapshot.
 * This module never accepts an event from a browser.
 */
import {fetchCurrentCommentModeration} from "./personal-push-comment-moderation.js";
import {resolveCurrentMedalRecipient} from "./personal-push-medal-recipient.js";
import {decideSocialPushDelivery} from "./personal-push-social-send-check.js";
const commentIdFromKey=key=>{
 const match=typeof key==="string"&&/^medal-trash-talk:comment:([1-9][0-9]*)$/.exec(key);
 if(!match)return null;
 const id=Number(match[1]);return Number.isSafeInteger(id)?id:null;
};
export async function verifyReservedMedalComment({
 db,event,medalIndex,sourceVerified=false,enabled=false
}={}){
 if(!enabled)return {send:false,reason:"disabled"};
 if(!event||event.kind!=="medal_trash_talk"||event.status!=="reserved")
   return {send:false,reason:"invalid-reserved-event"};
 const commentId=commentIdFromKey(event.event_key);
 if(commentId===null)return {send:false,reason:"invalid-comment-key"};
 if(sourceVerified!==true)return {send:false,reason:"unverified-score-source"};
 try{
   const moderation=await fetchCurrentCommentModeration({db,commentId,enabled:true});
   if(!moderation.checked||!moderation.source)
     return {send:false,reason:"comment-missing-or-uncertain"};
   if(moderation.source.is_hidden!==false)
     return {send:false,reason:"comment-hidden"};
   const owner=await resolveCurrentMedalRecipient({
     db,medalIndex,scoreId:event.score_id,
     expectedPlayerId:event.recipient_player_id,
     sourceVerified:true,enabled:true
   });
   if(!owner.verified)return {send:false,reason:owner.reason};
   return decideSocialPushDelivery({
     event,source:moderation.source,medal:owner.medal,
     recipientPlayerId:event.recipient_player_id,
     moderationChecked:true,medalChecked:true,enabled:true
   });
 }catch{
   return {send:false,reason:"verification-error"};
 }
}
