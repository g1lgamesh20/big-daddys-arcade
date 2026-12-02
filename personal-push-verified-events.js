/* Server-only preparation of verified arcade events for the personal push outbox.
 * No DB calls, provider calls, or browser identity claims in this module.
 * The caller must fetch ownerHandle from an authoritative iScored score snapshot,
 * and verified achievement unlocks from the approved awards pipeline.
 */
import { planPersonalNotification } from "./personal-push-event-policy.js";
const handle = v => typeof v === "string" ? v.trim().toUpperCase() : "";
const validId = n => Number.isSafeInteger(n) && n > 0;
const validDate = v => typeof v === "string" && Number.isFinite(Date.parse(v));
const canonical = v => typeof v === "string" && /^[A-Z0-9 ]{1,24}$/.test(handle(v));
const base = "https://g1lgamesh20.github.io/big-daddys-arcade/";

export function prepareVerifiedSocialEvent(source, trustedScore, cutoff) {
  if (!source || !trustedScore || !validId(source.id) ||
      !validId(source.score_id) || source.score_id !== trustedScore.scoreId ||
      !canonical(trustedScore.ownerHandle) || !canonical(source.player_initials) ||
      !validDate(source.occurred_at) || !validDate(cutoff) ||
      Date.parse(source.occurred_at) < Date.parse(cutoff)) return null;
  if (trustedScore.verified !== true || trustedScore.isMedal !== true) return null;
  if (source.is_hidden === true || source.event_action === "remove" ||
      source.event_action === "delete") return null;
  const type = source.kind === "comment" ? "medal_trash_talk" :
    source.kind === "reaction" && source.event_action === "add" && source.new_reaction
      ? "medal_props" : null;
  if (!type) return null;
  const sourceId = (type === "medal_trash_talk" ? "comment:" : "reaction-event:") + source.id;
  const planned = planPersonalNotification({
    type, sourceId, scoreId: source.score_id,
    actor: source.player_initials, recipient: trustedScore.ownerHandle,
  });
  if (!planned) return null;
  return {
    event_key: planned.key, recipient_handle: planned.recipient,
    kind: type, score_id: source.score_id,
    title: planned.title, body: planned.body,
    target_url: planned.url || base,
    occurred_at: source.occurred_at,
    // Two-hour Props aggregation will be implemented by a separate digest worker.
    due_at: type === "medal_props"
      ? new Date(Date.parse(source.occurred_at) + 2*60*60*1000).toISOString()
      : source.occurred_at,
  };
}

export function prepareVerifiedAchievement(unlock, cutoff) {
  if (!unlock || unlock.verified !== true || !canonical(unlock.ownerHandle) ||
      typeof unlock.awardKey !== "string" || !/^[a-zA-Z0-9:_-]{1,160}$/.test(unlock.awardKey) ||
      !validDate(unlock.occurred_at) || !validDate(cutoff) ||
      Date.parse(unlock.occurred_at) < Date.parse(cutoff)) return null;
  const planned = planPersonalNotification({
    type:"achievement",sourceId:unlock.awardKey,
    recipient:unlock.ownerHandle,trophy:unlock.trophyName,
  });
  if (!planned) return null;
  return {
    event_key:planned.key,recipient_handle:planned.recipient,kind:"achievement",
    score_id:null,title:planned.title,body:planned.body,
    target_url:planned.url || base,
    occurred_at:unlock.occurred_at,due_at:unlock.occurred_at,
  };
}
