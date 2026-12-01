/* Pure personal push delivery gate. No provider credentials, network or database.
 * The caller MUST fetch these records from the private schema using a service
 * credential; never trust client-provided device/subscription records.
 */
export function eligiblePersonalSubscriptions(playerId, devices, subscriptions) {
  if (!playerId || !Array.isArray(devices) || !Array.isArray(subscriptions)) return [];
  const active = new Set(devices.filter(d =>
    d.player_id === playerId && !d.revoked_at && d.auth_user_id
  ).map(d => d.id));
  return [...new Set(subscriptions.filter(s =>
    active.has(s.device_id) && !s.revoked_at &&
    typeof s.subscription_id === "string" &&
    /^[a-zA-Z0-9-]{8,200}$/.test(s.subscription_id)
  ).map(s => s.subscription_id))];
}
export function shouldSendPersonalEvent(event, cutoff) {
  if (!event || event.status !== "pending") return false;
  if (!["achievement","medal_trash_talk","medal_props"].includes(event.kind)) return false;
  if (!event.recipient_player_id || !event.event_key) return false;
  const due = Date.parse(event.due_at);
  const occurred = Date.parse(event.occurred_at);
  const start = Date.parse(cutoff);
  return Number.isFinite(due) && Number.isFinite(occurred) &&
    Number.isFinite(start) && occurred >= start && due <= Date.now();
}
