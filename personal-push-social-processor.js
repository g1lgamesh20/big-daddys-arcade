/* Trusted backend-only social ingestion coordinator.
 * No scheduler, browser entrypoint, secrets or provider calls.
 * The caller MUST authenticate the full iScored score feed and provide a
 * privileged server DB client and operator-approved activation cursors.
 */
import {validateCurrentScoreSource} from "./personal-push-score-source-preflight.js";
import {buildCurrentMedalIndex,resolveCurrentMedal} from "./personal-push-current-medals.js";
import {collectSocialEvents} from "./personal-push-social-collector.js";
import {prepareTrustedMedalSocialBatch} from "./personal-push-social-bridge.js";
import {enqueueVerifiedPersonalPushEvents} from "./personal-push-outbox-adapter.js";
import {advancePersonalPushCursor} from "./personal-push-cursor-checkpoint.js";

export async function processPersonalPushSocialPage({
  db,currentScores,scoreSource,cutoff,commentCursor,reactionCursor,limit=100,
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
  // URL metadata alone is not proof of origin: the trusted backend must
  // supply authenticated fetch metadata and independently confirm approvals.
  const preflight=validateCurrentScoreSource({
    ...scoreSource,payload:currentScores
  });
  if(!preflight.ok) throw new Error("Current iScored source rejected: "+preflight.reason);
  const currentMedals=buildCurrentMedalIndex(currentScores,{trustedSource:true});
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
    // An unresolved score may be pending approval, removed from a partial feed,
    // or no longer in the Top 3. We cannot distinguish those cases yet.
    // Hold this stream cursor rather than permanently discarding its events.
    // A small-arcade operator can inspect this diagnostic; no extra table needed.
    for(const row of rows) {
      if(!resolveCurrentMedal(currentMedals,row.score_id)) {
        // Only validated numeric identifiers appear here, never player names,
        // registration codes, device identifiers, or push credentials.
        const eventId=Number.isSafeInteger(row.id)&&row.id>0?row.id:"invalid";
        const scoreId=Number.isSafeInteger(row.score_id)&&row.score_id>0
          ? row.score_id:"invalid";
        throw new Error(
          "Unresolved current medal ownership; cursor held "+
          "(stream="+stream+", event_id="+eventId+", score_id="+scoreId+")"
        );
      }
    }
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
