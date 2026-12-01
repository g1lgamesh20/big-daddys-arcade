/* Trusted backend-only social ingestion coordinator.
 * No scheduler, browser entrypoint, secrets or provider calls.
 * The caller MUST authenticate the medals artifact and provide a
 * privileged server DB client and operator-approved activation cursors.
 */
import {collectSocialEvents} from "./personal-push-social-collector.js";
import {prepareTrustedMedalSocialBatch} from "./personal-push-social-bridge.js";
import {enqueueVerifiedPersonalPushEvents} from "./personal-push-outbox-adapter.js";
import {advancePersonalPushCursor} from "./personal-push-cursor-checkpoint.js";

export async function processPersonalPushSocialPage({
  db,currentScores,cutoff,commentCursor,reactionCursor,limit=100,
  trustedSource=false,authoritativeMedalOwnership=false,enabled=false
}={}) {
  if(!enabled) return {mode:"disabled",processed:0,inserted:0,advanced:[]};
  if(trustedSource!==true) throw new Error("Trusted medal provenance required");
  // A recent medals.json alert is NOT proof of current medal ownership.
  // This separate gate must only be enabled by a backend that independently
  // verifies every referenced score against an authoritative current source.
  if(authoritativeMedalOwnership!==true)
    throw new Error("Authoritative current medal ownership verification required");
  if(!currentScores || !Array.isArray(currentScores.scores))
    throw new Error("Complete current iScored scores required");
  const page=await collectSocialEvents({
    db,commentCursor,reactionCursor,limit,enabled:true
  });
  let processed=0,inserted=0;
  const advanced=[];
  // Process and checkpoint each stream independently. A later stream failure
  // cannot rewind an already committed stream; replay is idempotent.
  for(const [stream,rows,cursor,next] of [
    ["comments",page.comments,commentCursor,page.nextCommentCursor],
    ["reactions",page.reactions,reactionCursor,page.nextReactionCursor]
  ]) {
    if(!rows.length) continue;
    const prepared=prepareTrustedMedalSocialBatch({
      currentScores,comments:stream==="comments"?rows:[],
      reactions:stream==="reactions"?rows:[],cutoff,trustedSource:true
    });
    const result=await enqueueVerifiedPersonalPushEvents({
      db,events:prepared,cutoff,enabled:true
    });
    // Matching duplicates are accepted; rejected queue payloads hold cursors.
    // Invalid source rows are intentionally suppressed by the trusted bridge.
    // Do not checkpoint a queue result rejected by the server: it could be a
    // missing recipient or an unexpected schema mismatch.
    if(result.rejected>0)
      throw new Error("Unresolved personal push enqueue rejection; cursor held");
    await advancePersonalPushCursor({
      db,stream,expectedId:cursor,nextId:next,enabled:true
    });
    processed+=rows.length;
    inserted+=result.inserted;
    advanced.push(stream);
  }
  return {mode:"enabled",processed,inserted,advanced,hasMore:page.hasMore};
}
