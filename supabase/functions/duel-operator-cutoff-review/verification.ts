// Pure, no-network Duel result checks. Production deployment requires separate approval.
// iScored developer-confirmed naive timestamps are America/Chicago wall time.
export type ApprovedRow = {id: string | number; name: string; game: string | number;
  score: string | number; date: string};
export type DuelWindow = {challenger_name: string; opponent_handle: string;
  game_id: string | number; created_at: string; score_deadline: string};

const chicago = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
});
function parts(instant: number): number[] {
  const p = Object.fromEntries(chicago.formatToParts(new Date(instant))
    .filter(x => x.type !== "literal").map(x => [x.type, Number(x.value)]));
  return [p.year, p.month, p.day, p.hour, p.minute, p.second];
}
function utcParts(p: number[]): number {
  const [y, m, d, h, min, s] = p;
  const v = Date.UTC(y, m - 1, d, h, min, s);
  if (!Number.isFinite(v) || new Date(v).getUTCFullYear() !== y ||
      new Date(v).getUTCMonth() !== m - 1 || new Date(v).getUTCDate() !== d)
    throw new Error("invalid calendar date");
  return v;
}
export function submittedMillis(raw: string): number {
  if (typeof raw !== "string") throw new Error("missing timestamp");
  const s = raw.trim();
  if (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/i.test(s)) {
    const value = Date.parse(s.replace(" ", "T"));
    if (!Number.isFinite(value)) throw new Error("invalid offset timestamp");
    return value;
  }
  let match = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?$/.exec(s);
  let p: number[];
  if (match) p = match.slice(1).map(Number);
  else {
    match = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d\d)(?::(\d\d))? (AM|PM)$/i.exec(s);
    if (!match) throw new Error("unrecognized timestamp");
    const h = Number(match[4]);
    if (h < 1 || h > 12) throw new Error("invalid hour");
    p = [Number(match[3]), Number(match[1]), Number(match[2]),
      h % 12 + (match[7].toUpperCase() === "PM" ? 12 : 0), Number(match[5]), Number(match[6] || 0)];
  }
  p = p.map(v => v || 0);
  if (p[3] > 23 || p[4] > 59 || p[5] > 59) throw new Error("invalid clock");
  const naive = utcParts(p);
  // Solve local wall clock -> UTC using IANA zone rules, not a fixed -06 offset.
  let guess = naive + 6 * 3600000;
  for (let i = 0; i < 3; i++) {
    const actual = utcParts(parts(guess));
    guess += naive - actual;
  }
  if (parts(guess).some((v, i) => v !== p[i]))
    throw new Error("nonexistent or ambiguous Chicago wall time");
  // Fall-back repeated hour: fail closed rather than silently pick an instant.
  if (parts(guess - 3600000).every((v, i) => v === p[i]) ||
      parts(guess + 3600000).every((v, i) => v === p[i]))
    throw new Error("ambiguous Chicago DST hour");
  return guess;
}
export function firstEligible(rows: ApprovedRow[], handle: string, gameId: string | number,
  issued: string, deadline: string): {id: string; score: number} | null {
  const start = Date.parse(issued), end = Date.parse(deadline);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end)
    throw new Error("invalid Duel window");
  const matching: {id: string; score: number; at: number}[] = [];
  for (const row of rows) {
    if (String(row.name).trim().toUpperCase() !== handle.trim().toUpperCase() ||
        String(row.game) !== String(gameId)) continue;
    const at = submittedMillis(row.date);
    const score = Number(row.score);
    if (!Number.isSafeInteger(score) || score < 0 || typeof row.score === "boolean")
      throw new Error("invalid approved score");
    if (at >= start && at < end) matching.push({id: String(row.id), score, at});
  }
  matching.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  return matching[0] ? {id: matching[0].id, score: matching[0].score} : null;
}
export function verifyOperatorScores(duel: DuelWindow, rows: ApprovedRow[],
  a: number, b: number): {ok: boolean; reason: string; scoreIds?: string[]} {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 0 || b < 0)
    return {ok: false, reason: "invalid-scores"};
  const x = firstEligible(rows, duel.challenger_name, duel.game_id, duel.created_at, duel.score_deadline);
  const y = firstEligible(rows, duel.opponent_handle, duel.game_id, duel.created_at, duel.score_deadline);
  if (!x || !y) return {ok: false, reason: "awaiting-approval-reconciliation"};
  if (x.score !== a || y.score !== b) return {ok: false, reason: "scores-do-not-match-iscored"};
  return {ok: true, reason: "approved-scores-match", scoreIds: [x.id, y.id]};
}
