/* Server-only outbox adapter. No credentials, fetches, or browser entrypoint.
 * Caller MUST already verify iScored ownership and event provenance.
 * A service-role client may be supplied only by a trusted backend.
 */
const kinds=new Set(["achievement","medal_trash_talk","medal_props"]);
const validTime=s=>typeof s==="string" && Number.isFinite(Date.parse(s));
const validKey=s=>typeof s==="string" && /^[a-zA-Z0-9:_-]{1,160}$/.test(s);
const validHandle=s=>typeof s==="string" && /^[A-Z0-9 ]{1,24}$/.test(s);
const validUrl=s=>typeof s==="string" &&
  /^https:\/\/g1lgamesh20\.github\.io\/big-daddys-arcade\/(?:#[a-z-]+)?$/.test(s);

export function toPersonalPushEnqueueArgs(event,cutoff) {
  if (!event || !validTime(cutoff) || !validTime(event.occurred_at) ||
      !validTime(event.due_at) || Date.parse(event.occurred_at)<Date.parse(cutoff) ||
      Date.parse(event.due_at)<Date.parse(event.occurred_at) ||
      !validKey(event.event_key) || !validHandle(event.recipient_handle) ||
      !kinds.has(event.kind) ||
      typeof event.title!=="string" || !event.title.length || event.title.length>120 ||
      typeof event.body!=="string" || !event.body.length || event.body.length>250 ||
      !validUrl(event.target_url) ||
      (event.kind!=="achievement" &&
       (!Number.isSafeInteger(event.score_id) || event.score_id<=0))) return null;
  return {
    p_event_key:event.event_key,
    p_recipient_handle:event.recipient_handle,
    p_kind:event.kind,
    p_score_id:event.kind==="achievement"?null:event.score_id,
    p_title:event.title,
    p_body:event.body,
    p_target_url:event.target_url,
    p_occurred_at:event.occurred_at,
    p_due_at:event.due_at,
    p_activation_cutoff:cutoff,
  };
}

export async function enqueueVerifiedPersonalPushEvents({events,cutoff,db,enabled=false}={}) {
  if (!enabled) return {mode:"disabled",attempted:0,inserted:0,duplicates:0,rejected:0};
  if (!Array.isArray(events) || !db || typeof db.rpc!=="function")
    throw new Error("Trusted server database client and event list required");
  let attempted=0,inserted=0,duplicates=0,rejected=0;
  const seen=new Set();
  for (const event of events) {
    const args=toPersonalPushEnqueueArgs(event,cutoff);
    if (!args || seen.has(args.p_event_key+":"+args.p_recipient_handle)) {
      if (!args) rejected++; else duplicates++;
      continue;
    }
    seen.add(args.p_event_key+":"+args.p_recipient_handle);
    attempted++;
    const {data,error}=await db.rpc("arcade_personal_push_enqueue_v2",args);
    if (error) throw new Error("Personal push enqueue failed");
    if (data==="inserted") inserted++;
    else if (data==="duplicate") duplicates++;
    else rejected++; // Invalid or ambiguous recipient, mismatched duplicate, or schema issue.
  }
  return {mode:"enabled",attempted,inserted,duplicates,rejected};
}
