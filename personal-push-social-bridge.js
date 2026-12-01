/* Pure server-side bridge: trusted iScored medal alert -> social event.
 * This module does NOT write to Supabase or send OneSignal messages.
 * Only a backend worker may set trustedSource=true after verifying the
 * medals.json artifact was fetched from the expected trusted source.
 */
import {buildCurrentMedalIndex,resolveCurrentMedal} from "./personal-push-current-medals.js";
import {prepareVerifiedSocialEvent} from "./personal-push-verified-events.js";

const positive = v => Number.isSafeInteger(Number(v)) && Number(v)>0 && /^\d+$/.test(String(v));
const mapComment = row => ({
  id:positive(row?.id)?Number(row.id):null,
  score_id:positive(row?.score_id)?Number(row.score_id):null,
  player_initials:row?.player_initials,
  occurred_at:row?.created_at,
  is_hidden:row?.is_hidden,
  kind:"comment",
});
const mapReaction = row => ({
  id:positive(row?.id)?Number(row.id):null,
  score_id:positive(row?.score_id)?Number(row.score_id):null,
  player_initials:row?.player_initials,
  occurred_at:row?.occurred_at,
  event_action:row?.event_action,
  new_reaction:row?.new_reaction,
  kind:"reaction",
});
export function prepareTrustedMedalSocialBatch({
  currentScores,comments=[],reactions=[],cutoff,trustedSource=false
}={}) {
  if (!trustedSource || !Array.isArray(comments) || !Array.isArray(reactions) ||
      typeof cutoff!=="string" || !Number.isFinite(Date.parse(cutoff))) return [];
  const index=buildCurrentMedalIndex(currentScores,{trustedSource:true});
  const output=[];
  for (const [rows,mapper] of [[comments,mapComment],[reactions,mapReaction]]) {
    for (const row of rows) {
      const event=mapper(row);
      const trustedScore=resolveCurrentMedal(index,event.score_id);
      if (!trustedScore) continue;
      const planned=prepareVerifiedSocialEvent(event,trustedScore,cutoff);
      if (planned) output.push(planned);
    }
  }
  const seen=new Set();
  return output.filter(item=>{
    if (seen.has(item.event_key)) return false;
    seen.add(item.event_key);
    return true;
  });
}
