/* Server-only outbox adapter. No credentials, fetches, or browser entrypoint.
 * Caller MUST already verify iScored ownership and event provenance.
 * A service-role client may be supplied only by a trusted backend.
 */
const kinds=new Set(["achievement","medal_trash_talk","medal_props"]);
const validTime=s=>typeof s==="string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(s) && Number.isFinite(Date.parse(s));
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


/* Convert an award from the trusted, permanent verified-challenge-awards.json
 * ledger to an achievement event. This is a pure planner, NOT a ledger fetcher,
 * publisher, or proof that an untrusted caller supplied genuine awards.
 * Only the trusted server-side award pipeline may invoke it, after reading its
 * own committed ledger. Activation cutoff prevents replay of old trophies.
 */
export function planVerifiedLedgerAchievement(award,cutoff) {
  if (!award || award.historical_backfill===true || !validTime(cutoff) || !validTime(award.verified_at) ||
      Date.parse(award.verified_at)<Date.parse(cutoff) ||
      typeof award.id!=="string" || !/^[A-Za-z0-9:_-]{1,145}$/.test(award.id) ||
      !validHandle(award.player) || typeof award.name!=="string" ||
      !award.name.trim() || typeof award.verification_method!=="string" ||
      !award.verification_method.trim() ||
      (/self.entered|unverified|preview|prospective/i.test(award.verification_method) &&
       award.verification_method!=="approved_first_gold_after_prospective_empty_game_observation"))
    return null;
  const title="🏆 ACHIEVEMENT UNLOCKED!";
  const body="You earned "+award.name.trim()+" in the Hall of Legends!";
  const event={
    event_key:"achievement:"+award.id,
    recipient_handle:award.player,
    kind:"achievement",
    title,body,
    target_url:"https://g1lgamesh20.github.io/big-daddys-arcade/#achievements",
    occurred_at:award.verified_at,
    due_at:award.verified_at,
  };
  return toPersonalPushEnqueueArgs(event,cutoff) ? event : null;
}


/* Compare two trusted snapshots of the permanent award ledger.
 * Only newly committed IDs qualify, and only after the activation cutoff.
 * This intentionally requires the previous snapshot: a full-ledger scan on
 * startup must never generate historical notifications.
 * Caller MUST authenticate both snapshots as server-owned ledger data.
 */
// Compare JSON ledger records independent of object key insertion order.
const canonicalLedgerValue=value=>{
  if (Array.isArray(value)) return value.map(canonicalLedgerValue);
  if (value && typeof value==="object")
    return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonicalLedgerValue(value[k])]));
  return value;
};
export function planNewVerifiedLedgerAchievements({previousLedger,currentLedger,cutoff}={}) {
  if (!validTime(cutoff) ||
      previousLedger?.schema_version!==1 || currentLedger?.schema_version!==1 ||
      !Array.isArray(previousLedger.awards) || !Array.isArray(currentLedger.awards))
    throw new Error("Trusted previous/current award ledgers and activation cutoff required");
  const previousIds=new Set();
  for (const award of previousLedger.awards) {
    if (!award || typeof award.id!=="string" || previousIds.has(award.id))
      throw new Error("Invalid previous award ledger");
    previousIds.add(award.id);
  }
  const currentIds=new Set();
  const events=[];
  const previousById=new Map(previousLedger.awards.map(a=>[a.id,a]));
  for (const award of currentLedger.awards) {
    if (!award || typeof award.id!=="string" || currentIds.has(award.id))
      throw new Error("Invalid current award ledger");
    currentIds.add(award.id);
    if (previousIds.has(award.id)) {
      // Existing awards are immutable. Reject rewritten evidence rather than
      // silently treating a modified historical award as already processed.
      if (JSON.stringify(canonicalLedgerValue(previousById.get(award.id)))!==JSON.stringify(canonicalLedgerValue(award)))
        throw new Error("Award ledger history changed; notification batch rejected");
      continue;
    }
    const event=planVerifiedLedgerAchievement(award,cutoff);
    if (event) events.push(event);
  }
  // A missing prior ID indicates an incomplete or rewritten source snapshot.
  for (const id of previousIds) if (!currentIds.has(id))
    throw new Error("Award ledger history changed; notification batch rejected");
  return events;
}


/* Trusted backend integration point for the award pipeline.
 * The caller supplies two authenticated, immutable snapshots taken around a
 * successful ledger commit. No file/network access or scheduler is included.
 * Disabled by default; never mark a snapshot processed on an RPC rejection.
 */
export async function enqueueNewVerifiedLedgerAchievements({
  previousLedger,currentLedger,cutoff,db,enabled=false
}={}) {
  if (!enabled) return {mode:"disabled",attempted:0,inserted:0,duplicates:0,rejected:0};
  const events=planNewVerifiedLedgerAchievements({previousLedger,currentLedger,cutoff});
  const result=await enqueueVerifiedPersonalPushEvents({events,cutoff,db,enabled:true});
  if (result.rejected!==0)
    throw new Error("Verified award notification enqueue rejected; retain ledger checkpoint");
  return result;
}

// Coverage expansion is prospective: do not replay trophies already in the ledger.
export const COVERAGE_EXPANDED_AT="2026-12-05T17:20:15Z";
const expandedVerifiedMethods=new Set([
  'server_verified_divine_milestone',
 "iscored_postfix_submission_time_operator_9am_approval_cutoff",
 "iscored_postfix_original_submission_9am_operator_approval",
 "permanent_verified_daily_champion_award_history",
 "approved_iscored_new_id_improved_existing_gold",
 "approved_iscored_original_submission_timestamp",
 "postfix_approved_iscored_original_submission_time_and_whitelisted_game_id",
 "approved_near_miss_within_1pct_after_observed_gold_baseline",
 "postcutover_approved_reclaim_after_observed_gold_loss",
 "two_distinct_postcutover_approved_gold_takeovers_same_eastern_day",
 "approved_score_final_five_minutes_et_above_prestart_locked_daily_champion",
 "postcutover_approved_scores_and_observed_gold_takeover"
]);
const monthlyAward=a=>/^gotm_(?:champion|podium_[123]|beat_average|beat_player_average)$/.test(a.type||"") &&
 a.verification_method==="iscored_postfix_original_submission_9am_operator_approval" &&
 a.event_month===a.date?.slice(0,7);
const monthlyMilestone=a=>/^monthly_(?:participation_milestone|streak)$/.test(a.type||"") &&
 a.verification_method==="permanent_verified_event_history";
const afterExpansion=a=>validTime(a.verified_at)&&Date.parse(a.verified_at)>=Date.parse(COVERAGE_EXPANDED_AT);
const duelNames=Object.freeze({
 secret_frogger_management:"Frogger Management",secret_fatality_dealt:"Finish Him!",secret_fatality_received:"That’ll Leave a Mark",
 duel_issue:"I CHALLENGE YOU!",duel_answer:"ANSWERED THE CALL!",duel_first_blood:"FIRST BLOOD!",
 duel_roll:"ON A ROLL!",duel_undefeated:"UNDEFEATED!",duel_revenge:"SWEET REVENGE!",
 duel_wrong_guy:"YOU PICKED THE WRONG GUY!",duel_seasoned:"SEASONED GLADIATOR!",
 duel_chicken_no_more:"CHICKEN NO MORE!",duel_ghost_return:"WHO YA GONNA CALL?!",
 duel_five_wins:"FIVE DOWN!",duel_25_wins:"THE CONQUEROR!",duel_50_wins:"ARE YOU NOT ENTERTAINED?!",
 duel_25_plays:"BATTLE HARDENED!",duel_50_plays:"LEGEND OF THE ARENA!"
});
export function planVerifiedDuelAchievements(rows,cutoff){
 if(!Array.isArray(rows)||!validTime(cutoff))throw Error("Verified server Duel award list required");
 const events=[];
 for(const a of rows){
  if(!a||!Object.hasOwn(duelNames,a.type)||!validHandle(a.player)||a.id!==a.type+":"+a.player||
     !afterExpansion(a))continue;
  const event=planVerifiedLedgerAchievement({...a,name:duelNames[a.type],verification_method:"server_verified_duel_permanent_award"},cutoff);
  if(event)events.push(event);
 }
 return events;
}

/* Small-arcade recovery-safe achievement scan.
 * Read the server-owned permanent award ledger on every scheduled run.
 * The private outbox deduplicates immutable event keys, so a committed award
 * cannot be missed merely because the Git baseline advanced first.
 * Do not call from browsers or allow callers to submit their own ledger.
 * No independent iScored fetch is needed: this consumes the verified ledger.
 */
export function planCommittedVerifiedLedgerAchievements({ledger,cutoff}={}) {
  if(!validTime(cutoff)||ledger?.schema_version!==1||!Array.isArray(ledger.awards))
    throw new Error("Trusted committed award ledger and activation cutoff required");
  const ids=new Set(),events=[];
  for(const award of ledger.awards) {
    if(!award||typeof award.id!=="string"||ids.has(award.id))
      throw new Error("Invalid or duplicate committed award");
    ids.add(award.id);
    // A player-claimed discovery is a valid on-screen trophy, but it is not
    // independently verified ownership evidence for a personal push.
    const method=award.verification_method;
    // Explicit methods observed in the permanent server-maintained ledger.
    // Never treat a partial substring as proof (e.g. "unverified_approved_iscored").
    const verifiedMethods=new Set([
      "operator_confirmed_iscored_approved_photo_and_time",
      "iscored_postfix_submission_time_and_locked_prestart_baseline",
      "permanent_verified_event_history",
      "postcutover_approved_iscored_personal_best_evidence",
      "postfix_approved_iscored_original_submission_time",
      "operator_verified_daily_play_ledger",
      "server_verified_player_pass_moments",
      "gold_observed_24h_apart_no_recorded_loss",
      "approved_first_gold_after_prospective_empty_game_observation"
    ]);
    if(!verifiedMethods.has(method) && !(expandedVerifiedMethods.has(method)&&afterExpansion(award))) continue;
    // The legacy monthly champion record and Monthly Gold represent the same win.
    if(award.type==="gotm_champion") continue;
    // Launch-day eligibility uses the earned date, not a later approval time.
    // Otherwise pre-launch trophies approved after midnight could notify everyone.
    if(typeof award.date!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(award.date)) continue;
    // Monthly awards use the first of the competition month as their ledger date,
    // not their January finalization date. Allow December forward only after rollout.
    const monthly=(monthlyAward(award)||monthlyMilestone(award))&&award.date>="2026-12-01"&&afterExpansion(award);
    if(!monthly && award.date<"2026-12-02") continue;
    if(expandedVerifiedMethods.has(method)&&!monthly&&award.date<"2026-12-05")continue;
    const event=planVerifiedLedgerAchievement(award,cutoff);
    if(event) events.push(event);
  }
  return events;
}
export async function enqueueCommittedVerifiedLedgerAchievements({
  ledger,cutoff,db,enabled=false
}={}) {
  if(!enabled)return {mode:"disabled",attempted:0,inserted:0,duplicates:0,rejected:0};
  const events=planCommittedVerifiedLedgerAchievements({ledger,cutoff});
  const result=await enqueueVerifiedPersonalPushEvents({events,cutoff,db,enabled:true});
  if(result.rejected!==0)
    throw new Error("Committed award notification enqueue rejected; retry after review");
  return result;
}

// New source rollout: recover recent omissions, not a lifetime replay.
export const SERVER_AWARD_PUSH_START="2026-12-27T00:00:00Z";
const triviaNames=Object.freeze({
 trivia_correct_1:"Insert Coin",
 trivia_correct_25:"Arcade Scholar",
 trivia_correct_100:"Gaming Historian",
 trivia_correct_250:"Human Encyclopedia",
 trivia_correct_500:"The Game Guru",
 trivia_attendance_7:"Perfect Attendance",
 trivia_attendance_weeks_2:"Dedicated Player",
 trivia_attendance_weeks_4:"Arcade Devotee",
 trivia_attendance_weeks_8:"Creature of Habit",
 trivia_attendance_weeks_12:"Unwavering Dedication",
 trivia_attendance_180:"Faithful Legend",
 trivia_streak_3:"Trivia Hot Streak",
 trivia_streak_5:"Trivia Lightning",
 trivia_perfect_weeks_1:"Flawless Victory",
 trivia_perfect_weeks_2:"Unstoppable Mind",
 trivia_perfect_weeks_4:"Mastermind",
 trivia_participation_25:"Frequent Visitor",
 trivia_participation_100:"Arcade Regular",
 trivia_participation_250:"Trivia Enthusiast",
 trivia_participation_500:"Trivia Loyalist",
 trivia_year_360:"Year of Legends",
 trivia_year_platinum:"The Trivia Immortal",
 trivia_birthday:"Birthday Bonus",
});

export function planVerifiedServerAwards(rows,cutoff,source){
 if(!Array.isArray(rows)||!validTime(cutoff))throw Error("Verified server award list required");
 if(source!=="trivia"&&source!=="hero")throw Error("Unknown award source");
 const floor=Date.parse(cutoff)>Date.parse(SERVER_AWARD_PUSH_START)?cutoff:SERVER_AWARD_PUSH_START;
 const events=[];
 for(const a of rows){
  if(!a||!validHandle(a.player)||!/^\d{4}-\d{2}-\d{2}$/.test(a.date||""))continue;
  let id=a.type+":"+a.player;
  if(a.type==="trivia_year_360"){
   const year=Number(a.date.slice(0,4));
   if(Number(a.event_year)!==year)continue;
   id+=":"+year;
  }
  const name=source==="trivia"&&Object.hasOwn(triviaNames,a.type)?triviaNames[a.type]:
    source==="hero"&&a.type==="secret_everyday_hero"&&a.id===id?"Everyday Hero":null;
  if(!name)continue;
  const event=planVerifiedLedgerAchievement({...a,id,name,verification_method:"server_verified_"+source},floor);
  if(event)events.push(event);
 }
 return events;
}
