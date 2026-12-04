export const REACTIONS = new Set(["heart","invader","joystick","gamepad","quarter","trophy","poop","angry"]);
export function requestedScoreIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 40) return null;
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !/^[1-9]\d{0,15}$/.test(item) || !Number.isSafeInteger(Number(item))) return null;
    if (!ids.includes(item)) ids.push(item);
  }
  return ids;
}
export function ownApprovedScoreIds(rows: unknown[], handle: string, requested: string[]): string[] {
  const wanted = new Set(requested), owners = new Map<string, Set<string>>();
  for (const raw of rows) {
    const row = raw as {id?: unknown; name?: unknown};
    if (!row || typeof row.name !== "string") continue;
    const id = String(row.id ?? "");
    if (!wanted.has(id)) continue;
    const owner = row.name.trim().toUpperCase();
    if (!owners.has(id)) owners.set(id, new Set());
    owners.get(id)!.add(owner);
  }
  return requested.filter(id => {
    const set = owners.get(id);
    return set?.size === 1 && set.has(handle.trim().toUpperCase());
  });
}
export function publicInboxReactionRows(rows: unknown[], owned: string[]) {
  const ids = new Set(owned);
  return rows.flatMap(raw => {
    const row = raw as {score_id?: unknown; player_initials?: unknown; reaction?: unknown; updated_at?: unknown; created_at?: unknown};
    if (!row || !ids.has(String(row.score_id)) || typeof row.reaction !== "string" || !REACTIONS.has(row.reaction)) return [];
    const sender = typeof row.player_initials === "string" ? row.player_initials.trim().toUpperCase() : "";
    const occurred = typeof row.updated_at === "string" && Number.isFinite(Date.parse(row.updated_at)) ? row.updated_at : row.created_at;
    return [{
      score_id: String(row.score_id),
      reaction: row.reaction,
      sender_initials: /^[A-Z0-9 ]{1,3}$/.test(sender) ? sender : null,
      occurred_at: typeof occurred === "string" && Number.isFinite(Date.parse(occurred)) ? occurred : null,
    }];
  }).sort((a,b)=>(Date.parse(b.occurred_at??"")||0)-(Date.parse(a.occurred_at??"")||0));
}
