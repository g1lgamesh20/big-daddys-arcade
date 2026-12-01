/* REVIEW ONLY. Build a current medal index only after source preflight.
 * A caller boolean does NOT independently prove iScored approval semantics.
 * No network, database writes, queue claims or provider calls.
 */
import {validateCurrentScoreSource} from "./personal-push-score-source-preflight.js";
import {buildCurrentMedalIndex} from "./personal-push-current-medals.js";
import {prepareVerifiedPropsDigest} from "./personal-push-props-pre-send.js";
export async function preparePropsDigestFromCurrentScores({
 db,digest,currentScores,scoreSource,enabled=false
}={}){
 const reject=reason=>({send:false,reason,targets:[]});
 if(!enabled)return reject("disabled");
 const check=validateCurrentScoreSource({
  payload:currentScores,
  fetchedAt:scoreSource?.fetchedAt,now:scoreSource?.now,
  sourceUrl:scoreSource?.sourceUrl,
  approvalSemanticsConfirmed:scoreSource?.approvalSemanticsConfirmed===true
 });
 if(!check.ok)return reject(check.reason);
 const medalIndex=buildCurrentMedalIndex(currentScores,{trustedSource:true});
 if(medalIndex.size===0)return reject("no-current-medals");
 return prepareVerifiedPropsDigest({
  db,digest,medalIndex,sourceVerified:true,enabled:true
 });
}
