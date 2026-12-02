/* REVIEW ONLY. Compose the existing independent Props checks.
 * No sends, DB writes, queue claims, or trust in browser-provided evidence.
 * Caller must supply a freshly authenticated, approved iScored medal index.
 */
import {verifyPropsDigestItems} from "./personal-push-props-items-verifier.js";
import {resolvePropsDigestRecipient} from "./personal-push-props-recipient.js";
import {decidePropsDigestDelivery} from "./personal-push-props-delivery-decision.js";
export async function prepareVerifiedPropsDigest({
 db,digest,medalIndex,sourceVerified=false,enabled=false
}={}){
 const reject=reason=>({send:false,reason,targets:[]});
 if(!enabled)return reject("disabled");
 if(sourceVerified!==true)return reject("unverified-score-source");
 const items=await verifyPropsDigestItems({
  db,digest,medalIndex,sourceVerified:true,enabled:true
 });
 if(items.verified!==true)return reject(items.reason);
 const recipient=await resolvePropsDigestRecipient({db,digest,enabled:true});
 if(recipient.eligible!==true)return reject(recipient.reason);
 return decidePropsDigestDelivery({
  digest,targets:recipient.targets,preference:recipient.preference,
  moderationVerified:true,ownershipVerified:true,enabled:true
 });
}
