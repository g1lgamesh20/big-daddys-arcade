/* Big Daddy's Arcade — personal push event policy.
 * Pure, side-effect-free planning. NOT a sender and NOT loaded in production.
 * The caller must resolve medal owner from trusted iScored score data and
 * recipient subscriptions from active Player Pass devices server-side.
 */
export const PERSONAL_PUSH_POLICY = Object.freeze({
  achievement: "immediate",
  medal_trash_talk: "immediate",
  medal_props: "two_hour_digest",
});
const normalize = value => typeof value === "string" ? value.trim().toUpperCase() : "";
const validHandle = value => /^[A-Z0-9 ]{1,24}$/.test(value);
const validScore = value => Number.isSafeInteger(value) && value > 0;
export function planPersonalNotification(event) {
  if (!event || !Object.hasOwn(PERSONAL_PUSH_POLICY, event.type)) return null;
  const recipient = normalize(event.recipient);
  const actor = normalize(event.actor);
  if (!validHandle(recipient) || (actor && !validHandle(actor))) return null;
  if (actor && actor === recipient) return null; // No self-notifications.
  if (event.type !== "achievement" && !validScore(event.scoreId)) return null;
  if (typeof event.sourceId !== "string" || !/^[a-zA-Z0-9:_-]{1,160}$/.test(event.sourceId)) return null;
  if (event.type === "achievement") {
    const trophy = typeof event.trophy === "string" ? event.trophy.trim().slice(0,90) : "";
    if (!trophy) return null;
    return {
      key: "achievement:" + event.sourceId, recipient, timing: "immediate",
      title: "🏆 ACHIEVEMENT UNLOCKED!",
      body: "You earned " + trophy + " in the Hall of Legends!",
      url: "https://g1lgamesh20.github.io/big-daddys-arcade/#achievements",
    };
  }
  if (!actor) return null;
  if (event.type === "medal_trash_talk") return {
    key: "medal-trash-talk:" + event.sourceId, recipient, timing: "immediate",
    title: "💬 YOU'VE BEEN TRASH TALKED!",
    body: actor + " left Trash Talk on your arcade medal!",
    url: "https://g1lgamesh20.github.io/big-daddys-arcade/#medal-club",
    scoreId: event.scoreId,
  };
  return {
    key: "medal-props:" + event.sourceId, recipient, timing: "two_hour_digest",
    title: "🙌 YOU GOT PROPS!",
    body: "Your arcade medal received some love!",
    url: "https://g1lgamesh20.github.io/big-daddys-arcade/#medal-club",
    scoreId: event.scoreId,
  };
}
export function buildPropsDigest(events) {
  const valid = events.filter(e => e?.timing === "two_hour_digest");
  const byRecipient = new Map();
  for (const event of valid) {
    if (!byRecipient.has(event.recipient)) byRecipient.set(event.recipient, new Set());
    byRecipient.get(event.recipient).add(event.key);
  }
  return [...byRecipient].map(([recipient, keys]) => ({
    recipient, count: keys.size,
    title: "🙌 THE ARCADE LOVES YOU!",
    body: "You received " + keys.size + " new Props on your medals!",
    url: "https://g1lgamesh20.github.io/big-daddys-arcade/#medal-club",
  }));
}
